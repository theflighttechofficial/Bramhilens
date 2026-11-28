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
from kalmozhi.synth import synth_glyph  # noqa: E402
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


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--per-class", type=int, default=400)
    ap.add_argument("--out", default="training/data/synth.npz")
    ap.add_argument("--seed", type=int, default=7)
    ap.add_argument("--workers", type=int, default=0)
    a = ap.parse_args()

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
