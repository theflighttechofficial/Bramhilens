"""Make "noise" training tiles: marks the reader's segmenter picks up that are NOT letters.

The classifier gets a 190th class, "noise", so it can reject pits, cracks, stains and bare stone instead of
forcing them into a letter. Tiles are cut exactly the way the reader cuts letter tiles:

  1. synthetic inscriptions (known letter mask): every segmented box that does not touch a letter
  2. real inscription patches (training/data/real/raw/stone_seg, hand-drawn stroke masks): segmented boxes
     and random crops well away from any stroke — real weathered stone
Usage:
    python training/gen_noise.py --out training/data/noise.npz
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))
from kalmozhi.script import MODEL_LABELS, NOISE_LABEL, tamil_to_brahmi  # noqa: E402
from kalmozhi.synth import _render_line, carve  # noqa: E402
from kalmozhi.vision.enhance import enhance  # noqa: E402
from kalmozhi.vision.normalize import prepare_glyph  # noqa: E402
from kalmozhi.vision.segment import find_boxes  # noqa: E402

PHRASES = ["கணிய் நந்தி", "வணிகன் மகன்", "பளிய் கொடுபிதொன்", "நெடுஞ்சழியன்", "அதியன் நெடுமான் அஞ்சி",
           "பானை ஒறி", "மதிரை", "இளங்கடுங்கோ", "பெரும்பதன் கல்", "உப்பு வணிகன்", "குவிரன் ஆதன்", "கொற்ற"]


def tile_of(gray: np.ndarray, box, dark: bool | None) -> np.ndarray:
    H, W = gray.shape
    p = box.pad(max(2, int(0.12 * max(box.w, box.h))), W, H)
    return (prepare_glyph(gray[p.y:p.y2, p.x:p.x2], dark) * 255).astype(np.uint8)


def from_synthetic(n_panels: int, rng: np.random.Generator) -> list[np.ndarray]:
    out = []
    for i in range(n_panels):
        sev = float(rng.uniform(0.2, 0.8))
        words = [tamil_to_brahmi(PHRASES[k]) for k in rng.choice(len(PHRASES), 2, replace=False)]
        lines = [_render_line(w, rng, 80) for w in words]
        gap = 40
        W = max(l.shape[1] for l in lines) + 160
        H = sum(l.shape[0] for l in lines) + gap * (len(lines) - 1) + 160
        mask = np.zeros((H, W), np.float32)
        y = 80
        for l in lines:
            mask[y:y + l.shape[0], 80:80 + l.shape[1]] = np.maximum(mask[y:y + l.shape[0], 80:80 + l.shape[1]], l)
            y += l.shape[0] + gap
        img = carve(mask, rng, sev)
        e = enhance(img)
        m = cv2.resize(mask, (e.gray.shape[1], e.gray.shape[0]), interpolation=cv2.INTER_AREA)
        m = cv2.dilate((m > 0.2).astype(np.uint8), np.ones((5, 5), np.uint8))
        for b in find_boxes(e.binary):
            if m[b.y:b.y2, b.x:b.x2].sum() == 0:  # touches no letter at all
                out.append(tile_of(e.gray, b, e.dark_strokes))
    return out


def from_real_stone(root: Path, rng: np.random.Generator, per_image: int = 2) -> list[np.ndarray]:
    imgs = root / "images"
    masks = {p.name[4:]: p for p in (root / "masks").glob("*.jpg")}
    out = []
    for p in sorted(imgs.glob("*.jpg")):
        if p.name not in masks:
            continue
        g = cv2.imread(str(p), 0)
        gt = cv2.dilate((cv2.imread(str(masks[p.name]), 0) > 127).astype(np.uint8), np.ones((9, 9), np.uint8))
        e = enhance(cv2.resize(g, (256, 256), interpolation=cv2.INTER_CUBIC))
        gt2 = cv2.resize(gt, (256, 256), interpolation=cv2.INTER_NEAREST)
        for b in find_boxes(e.binary):
            if gt2[b.y:b.y2, b.x:b.x2].sum() == 0 and b.w >= 6 and b.h >= 6:
                out.append(tile_of(e.gray, b, e.dark_strokes))
        # random bare-stone crops
        for _ in range(per_image):
            s = int(rng.integers(28, 72))
            y, x = int(rng.integers(0, 256 - s)), int(rng.integers(0, 256 - s))
            if gt2[y:y + s, x:x + s].sum() == 0:
                out.append((prepare_glyph(e.gray[y:y + s, x:x + s]) * 255).astype(np.uint8))
    return out


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--panels", type=int, default=500)
    ap.add_argument("--max-synthetic", type=int, default=2600)
    ap.add_argument("--max-real", type=int, default=1400)
    ap.add_argument("--stone", default=str(ROOT / "training" / "data" / "real" / "raw" / "stone_seg"))
    ap.add_argument("--out", default=str(ROOT / "training" / "data" / "noise.npz"))
    ap.add_argument("--seed", type=int, default=21)
    a = ap.parse_args()
    rng = np.random.default_rng(a.seed)
    syn = from_synthetic(a.panels, rng)
    syn = [syn[i] for i in rng.permutation(len(syn))[:a.max_synthetic]]
    real = from_real_stone(Path(a.stone), rng) if Path(a.stone).exists() else []
    real = [real[i] for i in rng.permutation(len(real))[:a.max_real]]
    x = np.stack(syn + real)
    y = np.full(len(x), MODEL_LABELS.index(NOISE_LABEL), np.int16)
    np.savez_compressed(a.out, x=x, y=y)
    print(f"{len(syn)} synthetic + {len(real)} real-stone noise tiles -> {a.out}")


if __name__ == "__main__":
    main()
