"""Export GlyphNet weights for the on-device TypeScript engine.

Folds every BatchNorm into the preceding convolution and writes:
    glyphnet.json  — layer list + labels
    glyphnet.bin   — float32 little-endian weights

Usage:
    python training/export_web.py --weights backend/models/glyphnet.pt --out app/public/model
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import numpy as np
import torch
import torch.nn as nn

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
sys.path.insert(0, str(Path(__file__).resolve().parent))
from kalmozhi.script import LABELS, MODEL_LABELS  # noqa: E402
from train import GlyphNet, load_glyphnet  # noqa: E402


def fold(conv: nn.Conv2d, bn: nn.BatchNorm2d) -> tuple[np.ndarray, np.ndarray]:
    w = conv.weight.detach().double()
    b = conv.bias.detach().double() if conv.bias is not None else torch.zeros(w.shape[0], dtype=torch.float64)
    scale = bn.weight.detach().double() / torch.sqrt(bn.running_var.double() + bn.eps)
    w = w * scale[:, None, None, None]
    b = (b - bn.running_mean.double()) * scale + bn.bias.detach().double()
    return w.float().numpy(), b.float().numpy()


def export(model: GlyphNet, out: Path) -> dict:
    model.eval()
    layers, chunks, offset = [], [], 0

    def add(arr: np.ndarray) -> int:
        nonlocal offset
        start = offset
        flat = np.ascontiguousarray(arr, dtype="<f4").ravel()
        chunks.append(flat)
        offset += flat.size
        return start

    mods = list(model.features)
    flat_mods: list[nn.Module] = []
    for m in mods:
        flat_mods.extend(list(m) if isinstance(m, nn.Sequential) else [m])
    i = 0
    while i < len(flat_mods):
        m = flat_mods[i]
        if isinstance(m, nn.Conv2d):
            bn = flat_mods[i + 1]
            assert isinstance(bn, nn.BatchNorm2d)
            relu = i + 2 < len(flat_mods) and isinstance(flat_mods[i + 2], nn.ReLU)
            w, b = fold(m, bn)
            layers.append({"type": "conv", "in": m.in_channels, "out": m.out_channels, "k": 3,
                           "relu": relu, "w": add(w), "b": add(b)})
            i += 3 if relu else 2
        elif isinstance(m, nn.MaxPool2d):
            layers.append({"type": "maxpool", "k": 2})
            i += 1
        else:
            raise ValueError(f"Unsupported layer {m}")
    layers.append({"type": "gap"})
    lin = [m for m in model.head if isinstance(m, nn.Linear)][0]
    layers.append({"type": "linear", "in": lin.in_features, "out": lin.out_features,
                   "w": add(lin.weight.detach().numpy()), "b": add(lin.bias.detach().numpy())})

    out.mkdir(parents=True, exist_ok=True)
    np.concatenate(chunks).astype("<f4").tofile(out / "glyphnet.bin")
    n_out = model.head[1].out_features
    labels = MODEL_LABELS if n_out == len(MODEL_LABELS) else LABELS
    spec = {"name": "glyphnet-v2" if n_out == len(MODEL_LABELS) else "glyphnet-v1", "input": [1, 48, 48], "layers": layers, "labels": labels}
    (out / "glyphnet.json").write_text(json.dumps(spec, ensure_ascii=False))
    return spec


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--weights", default="backend/models/glyphnet.pt")
    ap.add_argument("--out", default="app/public/model")
    a = ap.parse_args()
    model = load_glyphnet(a.weights)
    export(model, Path(a.out))
    # self-check: numpy re-implementation is not needed; parity is tested from TypeScript.
    print("wrote", Path(a.out) / "glyphnet.json", Path(a.out) / "glyphnet.bin")


if __name__ == "__main__":
    main()
