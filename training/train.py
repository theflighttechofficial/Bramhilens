"""Train the BrahmiLens glyph classifier and export it to ONNX.

Usage:
    python training/train.py --data training/data/synth.npz --epochs 12
    # with real letters (see real_data.py): font + carved real shapes + real train split, real val/test
    python training/train.py --data training/data/synth.npz,training/data/real_carved.npz \
        --real training/data/real.npz --arch wide --strong-aug --epochs 14
Outputs (default backend/models/):
    glyphnet.onnx, labels.json, metrics.json
"""
from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
from kalmozhi.script import LABELS, MODEL_LABELS  # noqa: E402


def block(cin: int, cout: int) -> nn.Sequential:
    return nn.Sequential(
        nn.Conv2d(cin, cout, 3, padding=1, bias=False), nn.BatchNorm2d(cout), nn.ReLU(inplace=True),
        nn.Conv2d(cout, cout, 3, padding=1, bias=False), nn.BatchNorm2d(cout), nn.ReLU(inplace=True),
    )


WIDTHS = {"base": (24, 48, 96, 192), "wide": (32, 64, 128, 256)}


class GlyphNet(nn.Module):
    """Compact VGG-style CNN, input 1×48×48 (base: 0.36M parameters, wide: 0.63M)."""

    def __init__(self, n_classes: int, widths: tuple[int, int, int, int] = WIDTHS["base"]):
        super().__init__()
        a, b, c, d = widths
        self.widths = tuple(widths)
        self.features = nn.Sequential(
            block(1, a), nn.MaxPool2d(2),      # 24
            block(a, b), nn.MaxPool2d(2),      # 12
            block(b, c), nn.MaxPool2d(2),      # 6
            nn.Conv2d(c, d, 3, padding=1, bias=False), nn.BatchNorm2d(d), nn.ReLU(inplace=True),
        )
        self.head = nn.Sequential(nn.Dropout(0.3), nn.Linear(d, n_classes))

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        x = self.features(x)
        x = F.adaptive_avg_pool2d(x, 1).flatten(1)
        return self.head(x)


def load_glyphnet(path: str | Path, n_classes: int | None = None) -> GlyphNet:
    """Load a saved state dict, working out the layer widths from the weights. If `n_classes` is larger than
    the saved head (e.g. adding the "noise" class to an older 189-class model), the extra outputs start at zero."""
    sd = torch.load(path, map_location="cpu")
    widths = (sd["features.0.0.weight"].shape[0], sd["features.2.0.weight"].shape[0],
              sd["features.4.0.weight"].shape[0], sd["features.6.weight"].shape[0])
    saved = sd["head.1.weight"].shape[0]
    n = n_classes or saved
    m = GlyphNet(n, widths)
    if n > saved:
        w = torch.zeros(n, sd["head.1.weight"].shape[1])
        b = torch.full((n,), float(sd["head.1.bias"].min()) - 2.0)
        w[:saved], b[:saved] = sd["head.1.weight"], sd["head.1.bias"]
        sd = {**sd, "head.1.weight": w, "head.1.bias": b}
    m.load_state_dict(sd)
    m.eval()
    return m


def augment(x: torch.Tensor, strong: bool = False) -> torch.Tensor:
    """On-the-fly tensor augmentation. `strong` adds rotation/shear, stroke-width change, blur, noise and
    contrast changes — what separates real letters (pens, chisels, photos) from one clean font."""
    b = x.shape[0]
    theta = torch.zeros(b, 2, 3)
    s = 1 + (torch.rand(b) - 0.5) * (0.3 if strong else 0.2)
    if strong:
        ang = (torch.rand(b) - 0.5) * (2 * np.pi * 20 / 360)  # ±10°
        sh = (torch.rand(b) - 0.5) * 0.2
        cos, sin = torch.cos(ang), torch.sin(ang)
        ar = 1 + (torch.rand(b) - 0.5) * 0.2
        theta[:, 0, 0] = s * cos
        theta[:, 0, 1] = -s * sin + sh
        theta[:, 1, 0] = s * sin * ar
        theta[:, 1, 1] = s * cos * ar
    else:
        theta[:, 0, 0] = s
        theta[:, 1, 1] = s * (1 + (torch.rand(b) - 0.5) * 0.1)
    theta[:, :, 2] = (torch.rand(b, 2) - 0.5) * (0.2 if strong else 0.15)
    grid = F.affine_grid(theta, x.shape, align_corners=False)
    x = F.grid_sample(x, grid, align_corners=False)
    if strong:
        r = torch.rand(b)
        thick, thin = r < 0.2, (r >= 0.2) & (r < 0.35)
        if thick.any():
            x[thick] = F.max_pool2d(x[thick], 3, 1, 1)
        if thin.any():
            x[thin] = -F.max_pool2d(-x[thin], 3, 1, 1)
        blur = torch.rand(b) < 0.2
        if blur.any():
            x[blur] = F.avg_pool2d(x[blur], 3, 1, 1, count_include_pad=False)
        noisy = torch.rand(b) < 0.3
        if noisy.any():
            x[noisy] = x[noisy] + torch.randn_like(x[noisy]) * torch.rand(int(noisy.sum()), 1, 1, 1) * 0.12
        gam = torch.rand(b) < 0.3
        if gam.any():
            g = torch.exp((torch.rand(int(gam.sum()), 1, 1, 1) - 0.5) * 1.2)
            x[gam] = x[gam].clamp(0, 1) ** g
        x = x.clamp(0, 1)
    flip = torch.rand(b) < (0.05 if strong else 0.10)  # robustness to wrong polarity estimates
    x[flip] = 1 - x[flip]
    for i in torch.nonzero(torch.rand(b) < 0.3).flatten().tolist():
        cy, cx = np.random.randint(0, 48, 2)
        x[i, :, max(0, cy - 5):cy + 5, max(0, cx - 5):cx + 5] = 0
    return x


def predict(model: nn.Module, x: torch.Tensor, bs: int = 512) -> torch.Tensor:
    model.eval()
    with torch.no_grad():
        return torch.cat([model(x[i:i + bs]) for i in range(0, len(x), bs)]) if len(x) else torch.zeros(0, len(MODEL_LABELS))


def fit_temperature(logits: torch.Tensor, y: torch.Tensor) -> float:
    """Temperature scaling (Guo et al. 2017): one scalar that makes confidences match accuracy."""
    log_t = torch.zeros(1, requires_grad=True)
    opt = torch.optim.LBFGS([log_t], lr=0.1, max_iter=200)

    def closure():
        opt.zero_grad()
        loss = F.cross_entropy(logits / log_t.exp(), y)
        loss.backward()
        return loss

    opt.step(closure)
    return float(log_t.exp())


def ece(logits: torch.Tensor, y: torch.Tensor, bins: int = 15) -> float:
    p = logits.softmax(1)
    conf, pred = p.max(1)
    acc = (pred == y).float()
    e = torch.zeros(1)
    for lo in range(bins):
        m = (conf > lo / bins) & (conf <= (lo + 1) / bins)
        if m.any():
            e += m.float().mean() * (conf[m].mean() - acc[m].mean()).abs()
    return float(e)


REAL_SOURCES = {1: "handwritten", 2: "ashokan_hw", 3: "lanka_gan", 4: "lanka_photo", 5: "pen_photo"}


def load_sets(data: list[str], real: str | None):
    """Training tensors from the listed .npz files plus validation/test tensors from real.npz."""
    xs, ys, ws = [], [], []
    for path in data:
        d = np.load(path)
        xs.append(d["x"])
        ys.append(d["y"])
        ws.append(np.full(len(d["y"]), 1.0, np.float32))
    val, test = {}, {}
    if real:
        r = np.load(real)
        tr = r["split"] == 0
        xs.append(r["x"][tr])
        ys.append(r["y"][tr])
        ws.append(np.full(int(tr.sum()), 1.0, np.float32))
        for sid, name in REAL_SOURCES.items():
            for split_id, bucket in ((1, val), (2, test)):
                m = (r["src"] == sid) & (r["split"] == split_id)
                if m.any():
                    bucket[name] = (torch.from_numpy(r["x"][m]).float().div(255).unsqueeze(1),
                                    torch.from_numpy(r["y"][m].astype(np.int64)))
    x = torch.from_numpy(np.concatenate(xs)).float().div(255).unsqueeze(1)
    y = torch.from_numpy(np.concatenate(ys).astype(np.int64))
    return x, y, val, test


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", default="training/data/synth.npz", help="comma-separated .npz files (x, y)")
    ap.add_argument("--real", default=None, help="training/data/real.npz: adds its train split, validates and tests on real letters")
    ap.add_argument("--arch", choices=list(WIDTHS), default="base")
    ap.add_argument("--init", default=None, help="start from these weights (fine-tuning)")
    ap.add_argument("--strong-aug", action="store_true")
    ap.add_argument("--epochs", type=int, default=12)
    ap.add_argument("--batch", type=int, default=128)
    ap.add_argument("--lr", type=float, default=3e-3)
    ap.add_argument("--out", default="backend/models")
    ap.add_argument("--threads", type=int, default=0)
    ap.add_argument("--export-only", action="store_true", help="export existing glyphnet.pt to ONNX")
    ap.add_argument("--resume", action="store_true", help="continue from <out>/ckpt.pt after an interruption")
    a = ap.parse_args()
    if a.export_only:
        m = load_glyphnet(Path(a.out) / "glyphnet.pt")
        labels = MODEL_LABELS if m.head[1].out_features == len(MODEL_LABELS) else LABELS
        (Path(a.out) / "labels.json").write_text(json.dumps(labels, ensure_ascii=False))
        export_onnx(m, Path(a.out) / "glyphnet.onnx")
        print("exported", Path(a.out) / "glyphnet.onnx")
        return
    if a.threads:
        torch.set_num_threads(a.threads)
    torch.manual_seed(0)
    np.random.seed(0)

    x, y, real_val, real_test = load_sets(a.data.split(","), a.real)
    perm = torch.randperm(len(x))
    n_val = max(len(x) // 20, 1)
    xv, yv = x[perm[:n_val]], y[perm[:n_val]]
    xt, yt = x[perm[n_val:]], y[perm[n_val:]]

    model = load_glyphnet(a.init, len(MODEL_LABELS)) if a.init else GlyphNet(len(MODEL_LABELS), WIDTHS[a.arch])
    n_params = sum(p.numel() for p in model.parameters())
    opt = torch.optim.AdamW(model.parameters(), lr=a.lr, weight_decay=1e-4)
    steps = a.epochs * ((len(xt) + a.batch - 1) // a.batch)
    sched = torch.optim.lr_scheduler.OneCycleLR(opt, max_lr=a.lr, total_steps=steps)
    print(f"train={len(xt)} val={len(xv)} real-val={sum(len(v[1]) for v in real_val.values())} "
          f"classes={len(MODEL_LABELS)} params={n_params:,} widths={model.widths}", flush=True)

    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    history, best, start = [], -1.0, 0
    ckpt = out / "ckpt.pt"
    if a.resume and ckpt.exists():
        c = torch.load(ckpt, map_location="cpu", weights_only=False)
        model.load_state_dict(c["model"])
        opt.load_state_dict(c["opt"])
        sched.load_state_dict(c["sched"])
        history, best, start = c["history"], c["best"], c["epoch"]
        torch.set_rng_state(c["rng"])
        print(f"resumed after epoch {start}", flush=True)
    for ep in range(start, a.epochs):
        model.train()
        t0, tot, correct, n = time.time(), 0.0, 0, 0
        order = torch.randperm(len(xt))
        for i in range(0, len(xt), a.batch):
            idx = order[i:i + a.batch]
            xb, yb = augment(xt[idx].clone(), a.strong_aug), yt[idx]
            o = model(xb)
            loss = F.cross_entropy(o, yb, label_smoothing=0.05)
            opt.zero_grad()
            loss.backward()
            opt.step()
            sched.step()
            tot += loss.item() * len(idx)
            correct += (o.argmax(1) == yb).sum().item()
            n += len(idx)
        lv = predict(model, xv)
        rec = {"epoch": ep + 1, "loss": round(tot / n, 4), "train_acc": round(correct / n, 4),
               "val_top1": round(float((lv.argmax(1) == yv).float().mean()), 4),
               "val_top5": round(float((lv.topk(5, 1).indices == yv[:, None]).any(1).float().mean()), 4),
               "sec": round(time.time() - t0)}
        for name, (rx, ry) in real_val.items():
            rec[f"real_{name}"] = round(float((predict(model, rx).argmax(1) == ry).float().mean()), 4)
        real_mean = float(np.mean([v for k, v in rec.items() if k.startswith("real_")])) if real_val else rec["val_top1"]
        score = 0.5 * rec["val_top1"] + 0.5 * real_mean
        rec["score"] = round(score, 4)
        history.append(rec)
        print(json.dumps(rec), flush=True)
        if score > best:
            best = score
            torch.save(model.state_dict(), out / "glyphnet.pt")  # best checkpoint so far
        torch.save({"model": model.state_dict(), "opt": opt.state_dict(), "sched": sched.state_dict(), "epoch": ep + 1,
                    "history": history, "best": best, "rng": torch.get_rng_state()}, ckpt)

    model = load_glyphnet(out / "glyphnet.pt", len(MODEL_LABELS))
    # Calibrate confidences on held-out letters (synthetic + real validation), then fold the temperature into
    # the last layer so the app, the API and ONNX all get calibrated probabilities with no code change.
    cal_x = torch.cat([xv] + [v[0] for v in real_val.values()])
    cal_y = torch.cat([yv] + [v[1] for v in real_val.values()])
    cal_logits = predict(model, cal_x)
    t = fit_temperature(cal_logits, cal_y)
    ece_before, ece_after = ece(cal_logits, cal_y), ece(cal_logits / t, cal_y)
    with torch.no_grad():
        model.head[1].weight.div_(t)
        model.head[1].bias.div_(t)
    torch.save(model.state_dict(), out / "glyphnet.pt")
    report = {"temperature": round(t, 4), "ece_before": round(ece_before, 4), "ece_after": round(ece_after, 4)}
    for name, (rx, ry) in real_test.items():
        lg = predict(model, rx)
        report[name] = {"n": len(ry), "top1": round(float((lg.argmax(1) == ry).float().mean()), 4),
                        "top5": round(float((lg.topk(5, 1).indices == ry[:, None]).any(1).float().mean()), 4)}
    print("calibration + real test:", json.dumps(report), flush=True)

    (out / "labels.json").write_text(json.dumps(MODEL_LABELS, ensure_ascii=False))
    (out / "metrics.json").write_text(json.dumps({"params": n_params, "widths": list(model.widths), "data": a.data,
                                                   "real": a.real, "strong_aug": a.strong_aug, "init": a.init,
                                                   "history": history, "test": report}, indent=2))
    export_onnx(model, out / "glyphnet.onnx")
    print("exported", out / "glyphnet.onnx")


def export_onnx(model: nn.Module, path: Path) -> None:
    model.eval()
    torch.onnx.export(model, torch.zeros(1, 1, 48, 48), path, input_names=["tile"], output_names=["logits"],
                      dynamic_axes={"tile": {0: "batch"}, "logits": {0: "batch"}}, opset_version=17,
                      dynamo=False)


if __name__ == "__main__":
    main()
