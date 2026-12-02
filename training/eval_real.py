"""Score glyph classifiers on the held-out REAL letters from real_data.py (never seen in training).

    python training/eval_real.py backend/models/glyphnet.pt [other.pt ...] [--json out.json]

For each model it reports top-1 / top-5 per source, in "fast" mode (one view per letter) and "thorough"
mode — exactly what the app does when Settings → Reading is set to Thorough: a letter whose first view is
unsure (best letter below THOROUGH_SURE and not clearly noise) is read again turned ±6° and the three
probability vectors are averaged (app/src/engine/tta.ts).
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import numpy as np
import torch
import torch.nn.functional as F

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "training"))
sys.path.insert(0, str(ROOT / "backend"))
from kalmozhi.script import MODEL_LABELS  # noqa: E402
from train import REAL_SOURCES, load_glyphnet, predict  # noqa: E402

NAMES = {"handwritten": "Handwritten scans", "ashokan_hw": "Ashokan, unseen writers", "lanka_gan": "Sri Lankan Early Brahmi (GAN)",
         "lanka_photo": "Real inscription photo crops", "pen_photo": "Phone photos of written letters"}


THOROUGH_SURE = 0.9  # keep equal to THOROUGH_SURE in app/src/engine/tta.ts


def rotate(x: torch.Tensor, deg: float) -> torch.Tensor:
    """Same rotation as rotateTile(tile, deg) in app/src/engine/tta.ts (checked by npm run test:engine)."""
    a = np.deg2rad(-deg)
    th = torch.tensor([[np.cos(a), -np.sin(a), 0], [np.sin(a), np.cos(a), 0]], dtype=torch.float32).expand(len(x), 2, 3)
    return F.grid_sample(x, F.affine_grid(th, x.shape, align_corners=False), align_corners=False)


def probs(model, x: torch.Tensor, thorough: bool) -> torch.Tensor:
    p = predict(model, x).softmax(1)
    if not thorough:
        return p
    noise = MODEL_LABELS.index("noise") if p.shape[1] == len(MODEL_LABELS) else None
    letters = p[:, :noise] if noise is not None else p
    unsure = letters.max(1).values < THOROUGH_SURE
    if noise is not None:
        unsure &= p[:, noise] < THOROUGH_SURE
    if not unsure.any():
        return p
    xs = x[unsure]
    avg = (p[unsure] + predict(model, rotate(xs, 6)).softmax(1) + predict(model, rotate(xs, -6)).softmax(1)) / 3
    p = p.clone()
    p[unsure] = avg
    return p


def evaluate(path: str, real: Path) -> dict:
    model = load_glyphnet(path)
    r = np.load(real)
    out: dict = {"model": path, "params": sum(p.numel() for p in model.parameters())}
    for mode in ("fast", "thorough"):
        res = {}
        for sid, name in REAL_SOURCES.items():
            m = (r["src"] == sid) & (r["split"] == 2)
            if not m.any():
                continue
            x = torch.from_numpy(r["x"][m]).float().div(255).unsqueeze(1)
            y = torch.from_numpy(r["y"][m].astype(np.int64))
            p = probs(model, x, mode == "thorough")
            res[name] = {"n": int(m.sum()), "top1": round(float((p.argmax(1) == y).float().mean()), 4),
                         "top5": round(float((p.topk(5, 1).indices == y[:, None]).any(1).float().mean()), 4)}
        res["mean_top1"] = round(float(np.mean([v["top1"] for v in res.values()])), 4)
        out[mode] = res
    return out


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("models", nargs="+")
    ap.add_argument("--real", default=str(ROOT / "training" / "data" / "real.npz"))
    ap.add_argument("--json", default=None)
    a = ap.parse_args()
    torch.set_num_threads(2)
    results = [evaluate(m, Path(a.real)) for m in a.models]
    srcs = [k for k in results[0]["fast"] if k != "mean_top1"]
    print("| Test set | n | " + " | ".join(f"{Path(r['model']).parent.name or r['model']} fast | thorough" for r in results) + " |")
    print("|---|---|" + "---|---|" * len(results))
    for s in srcs:
        row = [NAMES.get(s, s), str(results[0]["fast"][s]["n"])]
        for r in results:
            row += [f"{r['fast'][s]['top1'] * 100:.1f}%", f"{r['thorough'][s]['top1'] * 100:.1f}%"]
        print("| " + " | ".join(row) + " |")
    row = ["**Mean**", ""]
    for r in results:
        row += [f"**{r['fast']['mean_top1'] * 100:.1f}%**", f"**{r['thorough']['mean_top1'] * 100:.1f}%**"]
    print("| " + " | ".join(row) + " |")
    if a.json:
        Path(a.json).write_text(json.dumps(results, indent=2))


if __name__ == "__main__":
    main()
