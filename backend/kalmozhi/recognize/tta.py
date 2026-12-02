"""Thorough reading: re-read unsure letter tiles under small rotations (test-time augmentation).

Mirrors app/src/engine/tta.ts line for line, so the Python reference and the on-device reader make the same
decisions (npm run test:engine checks the rotation against PyTorch's grid_sample).
"""
from __future__ import annotations

import numpy as np

TILE = 48
THOROUGH_ANGLES = (6.0, -6.0)  # extra views in degrees; the tile itself is always read first
THOROUGH_SURE = 0.9  # a tile whose best letter, or whose noise score, reaches this is not re-read


def rotate_tile(src: np.ndarray, degrees: float) -> np.ndarray:
    """Rotate a TILE×TILE tile about its centre (bilinear, zero fill), like rotateTile in tta.ts."""
    a = np.deg2rad(degrees)
    cos, sin = np.cos(a), np.sin(a)
    c = (TILE - 1) / 2
    yy, xx = np.mgrid[0:TILE, 0:TILE].astype(np.float64)
    dx, dy = xx - c, yy - c
    sx = cos * dx + sin * dy + c
    sy = -sin * dx + cos * dy + c
    x0 = np.floor(sx).astype(int)
    y0 = np.floor(sy).astype(int)
    fx, fy = sx - x0, sy - y0
    out = np.zeros((TILE, TILE), np.float64)
    for oy, ox, wgt in ((0, 0, (1 - fx) * (1 - fy)), (0, 1, fx * (1 - fy)), (1, 0, (1 - fx) * fy), (1, 1, fx * fy)):
        yi, xi = y0 + oy, x0 + ox
        ok = (xi >= 0) & (yi >= 0) & (xi < TILE) & (yi < TILE)
        out[ok] += src[yi[ok], xi[ok]] * wgt[ok]
    return out.astype(np.float32)


def needs_more_views(probs: np.ndarray, noise_index: int | None) -> np.ndarray:
    """Rows of `probs` (N, classes) whose first view is unsure: best letter below THOROUGH_SURE, not clearly noise."""
    letters = probs.copy()
    if noise_index is not None:
        letters[:, noise_index] = -1.0
    unsure = letters.max(axis=1) < THOROUGH_SURE
    if noise_index is not None:
        unsure &= probs[:, noise_index] < THOROUGH_SURE
    return unsure
