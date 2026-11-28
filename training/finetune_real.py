"""Fine-tune GlyphNet on real labelled glyph crops.

Input: a folder (or the zip from GET /api/export/corrections) with labels.csv:
    file,label[,predicted,scan_id]
    crops/abc.png,k:a,...
Real crops are mixed with synthetic data so the model does not forget rare classes.

Usage:
    python training/finetune_real.py --real kalmozhi-corrections.zip --synth training/data/synth.npz
"""
from __future__ import annotations

import argparse
import csv
import io
import sys
import zipfile
from pathlib import Path

import cv2
import numpy as np
import torch
import torch.nn.functional as F

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
sys.path.insert(0, str(Path(__file__).resolve().parent))
from kalmozhi.script import LABELS  # noqa: E402
from kalmozhi.vision.normalize import prepare_glyph  # noqa: E402
from train import GlyphNet, augment  # noqa: E402


def load_real(path: Path) -> tuple[np.ndarray, np.ndarray]:
    idx = {l: i for i, l in enumerate(LABELS)}
    xs, ys = [], []
    if path.suffix == ".zip":
        z = zipfile.ZipFile(path)
        rows = csv.DictReader(io.StringIO(z.read("labels.csv").decode()))
        read = lambda f: z.read(f)  # noqa: E731
    else:
        rows = csv.DictReader(open(path / "labels.csv", encoding="utf-8"))
        read = lambda f: (path / f).read_bytes()  # noqa: E731
    for r in rows:
        if r["label"] not in idx:
            continue
        img = cv2.imdecode(np.frombuffer(read(r["file"]), np.uint8), cv2.IMREAD_GRAYSCALE)
        if img is None:
            continue
        xs.append((prepare_glyph(img) * 255).astype(np.uint8))
        ys.append(idx[r["label"]])
    return np.array(xs), np.array(ys, np.int64)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--real", required=True, type=Path)
    ap.add_argument("--synth", default="training/data/synth.npz")
    ap.add_argument("--weights", default="backend/models/glyphnet.pt")
    ap.add_argument("--epochs", type=int, default=6)
    ap.add_argument("--real-repeat", type=int, default=20, help="oversample real crops")
    ap.add_argument("--out", default="backend/models")
    a = ap.parse_args()

    xr, yr = load_real(a.real)
    if len(xr) == 0:
        sys.exit("No usable real crops found.")
    d = np.load(a.synth)
    keep = np.random.default_rng(0).choice(len(d["x"]), size=min(len(d["x"]), 20000), replace=False)
    x = np.concatenate([d["x"][keep]] + [xr] * a.real_repeat)
    y = np.concatenate([d["y"][keep].astype(np.int64)] + [yr] * a.real_repeat)
    print(f"real={len(xr)} (x{a.real_repeat}) synth={len(keep)}")

    model = GlyphNet(len(LABELS))
    model.load_state_dict(torch.load(a.weights, map_location="cpu"))
    opt = torch.optim.AdamW(model.parameters(), lr=5e-4, weight_decay=1e-4)
    xt = torch.from_numpy(x).float().div(255).unsqueeze(1)
    yt = torch.from_numpy(y)
    for ep in range(a.epochs):
        model.train()
        order = torch.randperm(len(xt))
        correct = 0
        for i in range(0, len(xt), 128):
            idx = order[i:i + 128]
            out = model(augment(xt[idx].clone()))
            loss = F.cross_entropy(out, yt[idx], label_smoothing=0.05)
            opt.zero_grad()
            loss.backward()
            opt.step()
            correct += (out.argmax(1) == yt[idx]).sum().item()
        print(f"epoch {ep + 1}: train_acc={correct / len(xt):.3f}")

    out = Path(a.out)
    model.eval()
    torch.onnx.export(model, torch.zeros(1, 1, 48, 48), out / "glyphnet.onnx", input_names=["tile"],
                      output_names=["logits"], dynamic_axes={"tile": {0: "batch"}, "logits": {0: "batch"}},
                      opset_version=17, dynamo=False)
    torch.save(model.state_dict(), out / "glyphnet.pt")
    print("exported", out / "glyphnet.onnx")


if __name__ == "__main__":
    main()
