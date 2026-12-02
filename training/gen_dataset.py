"""Generate a synthetic Tamil-Brahmi glyph dataset.

Usage:
    python training/gen_dataset.py --per-class 400 --out training/data/synth.npz
"""
from __future__ import annotations

import argparse
import sys
import time
from multiprocessing import Pool
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))

from kalmozhi.script import GLYPHS  # noqa: E402
from kalmozhi.synth import synth_from_mask, synth_glyph  # noqa: E402
from kalmozhi.vision.enhance import enhance_gray  # noqa: E402
from kalmozhi.vision.normalize import prepare_glyph  # noqa: E402


def _work(args: tuple[int, int, int]) -> tuple[np.ndarray, np.ndarray]:
    cls, n, seed = args
    rng = np.random.default_rng(seed)
    text = GLYPHS[cls].brahmi
    xs = np.empty((n, 48, 48), np.uint8)
    for i in range(n):
        crop = synth_glyph(text, rng)
        if rng.random() < 0.6:
            # Same enhancement the reader applies to whole photos, at a panel-like scale.
            crop = enhance_gray(crop, sigma_px=max(crop.shape) * rng.uniform(0.6, 1.5), clahe_grid=2)
        tile = prepare_glyph(crop)
        xs[i] = (tile * 255).astype(np.uint8)
    return xs, np.full(n, cls, np.int16)


def _carve_masks(args: tuple[np.ndarray, int, int]) -> np.ndarray:
    """Real letter shapes (from training/real_data.py) carved into stone, `per` variants each."""
    masks, per, seed = args
    rng = np.random.default_rng(seed)
    out = np.empty((len(masks) * per, 48, 48), np.uint8)
    k = 0
    for m in masks:
        ys, xs = np.nonzero(m > 64)
        m = m[ys.min():ys.max() + 1, xs.min():xs.max() + 1] if len(xs) else m
        for _ in range(per):
            crop = synth_from_mask(m, rng)
            if rng.random() < 0.6:
                crop = enhance_gray(crop, sigma_px=max(crop.shape) * rng.uniform(0.6, 1.5), clahe_grid=2)
            out[k] = (prepare_glyph(crop) * 255).astype(np.uint8)
            k += 1
    return out


def carve_real(real: str, per: int, out: str, seed: int, workers: int) -> None:
    d = np.load(real)
    keep = d["mask_split"] == 0  # training split only — validation/test shapes stay unseen
    masks, ys = d["masks"][keep], d["mask_y"][keep]
    chunks = np.array_split(np.arange(len(masks)), max(1, len(masks) // 400))
    t0 = time.time()
    with Pool(workers or None) as pool:
        parts = pool.map(_carve_masks, [(masks[c], per, seed * 7919 + i) for i, c in enumerate(chunks)])
    x = np.concatenate(parts)
    y = np.repeat(ys, per).astype(np.int16)
    np.savez_compressed(out, x=x, y=y)
    print(f"{len(x)} carved real-shape samples from {len(masks)} masks, {time.time() - t0:.0f}s -> {out}")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--per-class", type=int, default=400)
    ap.add_argument("--from-real", help="carve the real letter shapes in this real.npz instead of font glyphs")
    ap.add_argument("--per-mask", type=int, default=2)
    ap.add_argument("--out", default="training/data/synth.npz")
    ap.add_argument("--seed", type=int, default=7)
    ap.add_argument("--workers", type=int, default=0)
    a = ap.parse_args()
    if a.from_real:
        carve_real(a.from_real, a.per_mask, a.out, a.seed, a.workers)
        return

    jobs = [(c, a.per_class, a.seed * 100_003 + c) for c in range(len(GLYPHS))]
    t0 = time.time()
    with Pool(a.workers or None) as pool:
        parts = pool.map(_work, jobs, chunksize=4)
    x = np.concatenate([p[0] for p in parts])
    y = np.concatenate([p[1] for p in parts])
    Path(a.out).parent.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(a.out, x=x, y=y)
    print(f"{len(x)} samples, {len(GLYPHS)} classes, {time.time() - t0:.0f}s -> {a.out}")


if __name__ == "__main__":
    main()
