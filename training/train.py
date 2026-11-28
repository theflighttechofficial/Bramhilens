"""Train the Kalmozhi glyph classifier and export it to ONNX.

Usage:
    python training/train.py --data training/data/synth.npz --epochs 12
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
from kalmozhi.script import LABELS  # noqa: E402


def block(cin: int, cout: int) -> nn.Sequential:
    return nn.Sequential(
        nn.Conv2d(cin, cout, 3, padding=1, bias=False), nn.BatchNorm2d(cout), nn.ReLU(inplace=True),
        nn.Conv2d(cout, cout, 3, padding=1, bias=False), nn.BatchNorm2d(cout), nn.ReLU(inplace=True),
    )


class GlyphNet(nn.Module):
    """Compact VGG-style CNN, ~0.6M parameters, input 1×48×48."""

    def __init__(self, n_classes: int):
        super().__init__()
        self.features = nn.Sequential(
            block(1, 24), nn.MaxPool2d(2),     # 24
            block(24, 48), nn.MaxPool2d(2),    # 12
            block(48, 96), nn.MaxPool2d(2),    # 6
            nn.Conv2d(96, 192, 3, padding=1, bias=False), nn.BatchNorm2d(192), nn.ReLU(inplace=True),
        )
        self.head = nn.Sequential(nn.Dropout(0.3), nn.Linear(192, n_classes))

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        x = self.features(x)
        x = F.adaptive_avg_pool2d(x, 1).flatten(1)
        return self.head(x)


def augment(x: torch.Tensor) -> torch.Tensor:
    """Cheap on-the-fly tensor augmentation: shift, scale, polarity flip, cutout."""
    b = x.shape[0]
    theta = torch.zeros(b, 2, 3)
    s = 1 + (torch.rand(b) - 0.5) * 0.2
    theta[:, 0, 0] = s
    theta[:, 1, 1] = s * (1 + (torch.rand(b) - 0.5) * 0.1)
    theta[:, :, 2] = (torch.rand(b, 2) - 0.5) * 0.15
    grid = F.affine_grid(theta, x.shape, align_corners=False)
    x = F.grid_sample(x, grid, align_corners=False)
    flip = torch.rand(b) < 0.10  # robustness to wrong polarity estimates
    x[flip] = 1 - x[flip]
    for i in torch.nonzero(torch.rand(b) < 0.3).flatten().tolist():
        cy, cx = np.random.randint(0, 48, 2)
        x[i, :, max(0, cy - 5):cy + 5, max(0, cx - 5):cx + 5] = 0
    return x


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", default="training/data/synth.npz")
    ap.add_argument("--epochs", type=int, default=12)
    ap.add_argument("--batch", type=int, default=128)
    ap.add_argument("--lr", type=float, default=3e-3)
    ap.add_argument("--out", default="backend/models")
    ap.add_argument("--threads", type=int, default=0)
    ap.add_argument("--export-only", action="store_true", help="export existing glyphnet.pt to ONNX")
    a = ap.parse_args()
    if a.export_only:
        m = GlyphNet(len(LABELS))
        m.load_state_dict(torch.load(Path(a.out) / "glyphnet.pt", map_location="cpu"))
        (Path(a.out) / "labels.json").write_text(json.dumps(LABELS, ensure_ascii=False))
        export_onnx(m, Path(a.out) / "glyphnet.onnx")
        print("exported", Path(a.out) / "glyphnet.onnx")
        return
    if a.threads:
        torch.set_num_threads(a.threads)
    torch.manual_seed(0)
    np.random.seed(0)

    d = np.load(a.data)
    x = torch.from_numpy(d["x"]).float().div(255).unsqueeze(1)
    y = torch.from_numpy(d["y"].astype(np.int64))
    perm = torch.randperm(len(x))
    n_val = max(len(x) // 10, 1)
    xv, yv = x[perm[:n_val]], y[perm[:n_val]]
    xt, yt = x[perm[n_val:]], y[perm[n_val:]]

    model = GlyphNet(len(LABELS))
    n_params = sum(p.numel() for p in model.parameters())
    opt = torch.optim.AdamW(model.parameters(), lr=a.lr, weight_decay=1e-4)
    steps = a.epochs * ((len(xt) + a.batch - 1) // a.batch)
    sched = torch.optim.lr_scheduler.OneCycleLR(opt, max_lr=a.lr, total_steps=steps)
    print(f"train={len(xt)} val={len(xv)} classes={len(LABELS)} params={n_params:,}")

    history = []
    for ep in range(a.epochs):
        model.train()
        t0, tot, correct, n = time.time(), 0.0, 0, 0
        order = torch.randperm(len(xt))
        for i in range(0, len(xt), a.batch):
            idx = order[i:i + a.batch]
            xb, yb = augment(xt[idx].clone()), yt[idx]
            out = model(xb)
            loss = F.cross_entropy(out, yb, label_smoothing=0.05)
            opt.zero_grad()
            loss.backward()
            opt.step()
            sched.step()
            tot += loss.item() * len(idx)
            correct += (out.argmax(1) == yb).sum().item()
            n += len(idx)
        model.eval()
        with torch.no_grad():
            vc, v5 = 0, 0
            for i in range(0, len(xv), 512):
                o = model(xv[i:i + 512])
                vc += (o.argmax(1) == yv[i:i + 512]).sum().item()
                v5 += (o.topk(5, 1).indices == yv[i:i + 512, None]).any(1).sum().item()
        rec = {"epoch": ep + 1, "loss": tot / n, "train_acc": correct / n,
               "val_top1": vc / len(xv), "val_top5": v5 / len(xv), "sec": round(time.time() - t0)}
        history.append(rec)
        print(json.dumps(rec), flush=True)
        Path(a.out).mkdir(parents=True, exist_ok=True)
        torch.save(model.state_dict(), Path(a.out) / "glyphnet.pt")  # checkpoint every epoch

    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    torch.save(model.state_dict(), out / "glyphnet.pt")
    (out / "labels.json").write_text(json.dumps(LABELS, ensure_ascii=False))
    (out / "metrics.json").write_text(json.dumps({"params": n_params, "data": a.data,
                                                   "history": history}, indent=2))
    export_onnx(model, out / "glyphnet.onnx")
    print("exported", out / "glyphnet.onnx")


def export_onnx(model: nn.Module, path: Path) -> None:
    model.eval()
    torch.onnx.export(model, torch.zeros(1, 1, 48, 48), path, input_names=["tile"], output_names=["logits"],
                      dynamic_axes={"tile": {0: "batch"}, "logits": {0: "batch"}}, opset_version=17,
                      dynamo=False)


if __name__ == "__main__":
    main()
