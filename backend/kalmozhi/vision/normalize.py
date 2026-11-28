"""Glyph tile normalization shared by training and inference.

Every glyph crop, synthetic or real, passes through `prepare_glyph` so the classifier
always sees the same kind of input: strokes bright on dark, centered, fixed size.

The browser engine (app/src/engine/) implements the same functions; keep them in sync.
"""
from __future__ import annotations

import math

import cv2
import numpy as np

TILE = 48  # classifier input size (pixels)
_INNER = 40  # glyph is fitted into this box inside the tile


def _to_gray(img: np.ndarray) -> np.ndarray:
    if img.ndim == 3:
        img = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    return img


def box_sizes(sigma: float, n: int = 3) -> list[int]:
    """Box widths whose n-fold convolution approximates a Gaussian of `sigma`."""
    w_ideal = math.sqrt(12 * sigma * sigma / n + 1)
    wl = int(math.floor(w_ideal))
    if wl % 2 == 0:
        wl -= 1
    wu = wl + 2
    m_ideal = (12 * sigma * sigma - n * wl * wl - 4 * n * wl - 3 * n) / (-4 * wl - 4)
    m = int(round(m_ideal))
    return [wl if i < m else wu for i in range(n)]


def fast_blur(img: np.ndarray, sigma: float) -> np.ndarray:
    """Gaussian approximation by three box blurs (O(1) per pixel for any sigma).

    Border: reflect-101, same as the browser engine.
    """
    out = img.astype(np.float32)
    for w in box_sizes(sigma):
        if w > 1:
            out = cv2.blur(out, (w, w), borderType=cv2.BORDER_REFLECT_101)
    return out


def guided_smooth(img: np.ndarray, r: int = 6, eps_frac: float = 0.15) -> np.ndarray:
    """Self-guided filter (He et al.): edge-preserving denoise built only from box means.

    O(1) per pixel, so the browser engine can run the exact same computation.
    """
    i = img.astype(np.float32)
    k = (2 * r + 1, 2 * r + 1)
    box = lambda x: cv2.blur(x, k, borderType=cv2.BORDER_REFLECT_101)  # noqa: E731
    mean_i = box(i)
    var_i = box(i * i) - mean_i * mean_i
    eps = (eps_frac * 255.0) ** 2
    a = var_i / (var_i + eps)
    b = mean_i - a * mean_i
    q = box(a) * i + box(b)
    return np.clip(np.floor(q + 0.5), 0, 255).astype(np.uint8)


def stroke_polarity_dark(gray: np.ndarray) -> bool:
    """True when strokes are darker than the surface (typical shadowed grooves).

    Heuristic: the crop border is mostly bare surface. Strokes are dark when the border
    falls on the bright side of the Otsu threshold. Ties fall back to "minority = stroke".
    """
    t, bw = cv2.threshold(gray, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    h, w = gray.shape
    b = max(1, min(h, w) // 8)
    border = np.concatenate([gray[:b].ravel(), gray[-b:].ravel(), gray[:, :b].ravel(), gray[:, -b:].ravel()])
    bright_border = float((border > t).mean())
    if abs(bright_border - 0.5) > 0.15:
        return bright_border > 0.5
    return float((bw > 0).mean()) > 0.5


def flatten_background(gray: np.ndarray, sigma_frac: float = 0.25, sigma_px: float | None = None) -> np.ndarray:
    """Remove slow illumination changes by dividing by a heavy blur. Returns uint8."""
    g = gray.astype(np.float32) + 1.0
    sigma = sigma_px if sigma_px is not None else max(2.0, sigma_frac * max(gray.shape))
    bg = fast_blur(g, sigma)
    out = g / bg
    lo, hi = float(out.min()), float(out.max())
    out = (out - lo) / max(hi - lo, 1e-6)
    return np.round(out * 255).astype(np.uint8)


def resize_area(img: np.ndarray, nw: int, nh: int) -> np.ndarray:
    interp = cv2.INTER_AREA if nw <= img.shape[1] and nh <= img.shape[0] else cv2.INTER_LINEAR
    return cv2.resize(img, (nw, nh), interpolation=interp)


def prepare_glyph(crop: np.ndarray, dark_strokes: bool | None = None) -> np.ndarray:
    """Return a float32 TILE×TILE array in [0, 1], strokes bright, aspect preserved."""
    gray = _to_gray(crop).astype(np.uint8)
    if gray.size == 0 or min(gray.shape) < 2:
        return np.zeros((TILE, TILE), np.float32)
    gray = flatten_background(gray)

    if dark_strokes is None:
        dark_strokes = stroke_polarity_dark(gray)
    if dark_strokes:
        gray = 255 - gray

    g = gray.astype(np.float32)
    lo, hi = np.percentile(g, 5), np.percentile(g, 99.5)
    g = np.clip((g - lo) / max(hi - lo, 1e-3), 0, 1)

    h, w = g.shape
    scale = _INNER / max(h, w)
    nh, nw = max(1, int(math.floor(h * scale + 0.5))), max(1, int(math.floor(w * scale + 0.5)))
    g = resize_area(g, nw, nh)
    tile = np.zeros((TILE, TILE), np.float32)
    y0, x0 = (TILE - nh) // 2, (TILE - nw) // 2
    tile[y0:y0 + nh, x0:x0 + nw] = g
    return tile
