"""Stone inscription image enhancement.

Single-photo pipeline (identical in the browser engine, app/src/engine/):
    resize -> grayscale -> background flattening -> guided-filter denoise -> CLAHE
Extra views for the UI:
    relief   — "virtual raking light": multi-direction gradient relief
    binary   — morphological top-hat + Otsu with automatic stroke polarity
"""
from __future__ import annotations

from dataclasses import dataclass

import cv2
import numpy as np

from .normalize import flatten_background, guided_smooth, stroke_polarity_dark  # noqa: F401

MAX_SIDE = 1600


@dataclass
class Enhanced:
    original: np.ndarray  # BGR, resized
    gray: np.ndarray  # enhanced grayscale (uint8)
    relief: np.ndarray  # raking-light relief (uint8)
    binary: np.ndarray  # strokes = 255 (uint8)
    dark_strokes: bool
    scale: float  # resize factor applied to the input


def load_image(data: bytes) -> np.ndarray:
    arr = np.frombuffer(data, np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        raise ValueError("Could not decode image. Use JPEG, PNG or WebP.")
    return img


def _resize(img: np.ndarray) -> tuple[np.ndarray, float]:
    h, w = img.shape[:2]
    s = min(1.0, MAX_SIDE / max(h, w))
    if s < 1.0:
        img = cv2.resize(img, (round(w * s), round(h * s)), interpolation=cv2.INTER_AREA)
    return img, s


def enhance_gray(gray: np.ndarray, sigma_px: float | None = None, clahe_grid: int = 8) -> np.ndarray:
    """Flatten illumination, denoise lightly, equalize locally. Shared with training."""
    flat = flatten_background(gray, sigma_frac=0.15, sigma_px=sigma_px)
    den = guided_smooth(flat)
    clahe = cv2.createCLAHE(clipLimit=2.5, tileGridSize=(clahe_grid, clahe_grid))
    return clahe.apply(den)


def relief_map(gray: np.ndarray) -> np.ndarray:
    """Average shaded relief from 8 light directions; emphasises carved edges."""
    g = cv2.GaussianBlur(gray.astype(np.float32), (0, 0), 1.2)
    gx = cv2.Sobel(g, cv2.CV_32F, 1, 0, ksize=3)
    gy = cv2.Sobel(g, cv2.CV_32F, 0, 1, ksize=3)
    mag = np.sqrt(gx ** 2 + gy ** 2)
    acc = np.zeros_like(g)
    for k in range(8):
        a = k * np.pi / 4
        acc += np.abs(gx * np.cos(a) + gy * np.sin(a))
    acc = 0.5 * acc / 8 + 0.5 * mag
    lo, hi = np.percentile(acc, 1), np.percentile(acc, 99.5)
    acc = np.clip((acc - lo) / max(hi - lo, 1e-6), 0, 1)
    return (acc * 255).astype(np.uint8)


def se_size(gray: np.ndarray) -> int:
    return max(15, min(gray.shape) // 20) | 1


def stroke_response(gray: np.ndarray, dark_strokes: bool) -> np.ndarray:
    """Morphological top-hat: keeps thin carved strokes, removes broad stone shading."""
    s = se_size(gray)
    se = cv2.getStructuringElement(cv2.MORPH_RECT, (s, s))
    g = cv2.GaussianBlur(gray, (0, 0), 1.0)
    op = cv2.MORPH_BLACKHAT if dark_strokes else cv2.MORPH_TOPHAT
    return cv2.morphologyEx(g, op, se)


def binarize(gray: np.ndarray, dark_strokes: bool) -> np.ndarray:
    resp = stroke_response(gray, dark_strokes)
    _t, bw = cv2.threshold(resp, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    bw = cv2.morphologyEx(bw, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3)))
    bw = cv2.morphologyEx(bw, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
    return bw


# Carved grooves usually photograph darker than the surface around them: strokes were darker in 84% of
# the real inscription patches in training/real_data.py's stone set (and in ~70% of synthetic panels).
# So light strokes must win clearly. A margin of 0.5 raised polarity accuracy from 57% to 75% on the real
# patches and from 83% to 84% on synthetic panels.
LIGHT_MARGIN = 0.5


def global_polarity(gray: np.ndarray) -> bool:
    """Pick the stroke polarity whose top-hat response is most bimodal and strongest, preferring dark."""
    scores = {}
    for dark in (True, False):
        r = stroke_response(gray, dark).astype(np.float32)
        hi = float(np.percentile(r, 99))
        med = float(np.median(r))
        scores[dark] = (hi - med) / (float(np.std(r)) + 1e-6)
    return not (scores[False] - scores[True] > LIGHT_MARGIN)


def enhance(img: np.ndarray, dark_strokes: bool | None = None) -> Enhanced:
    img, s = _resize(img)
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY) if img.ndim == 3 else img
    eq = enhance_gray(gray)
    if dark_strokes is None:
        dark_strokes = global_polarity(eq)
    return Enhanced(original=img, gray=eq, relief=relief_map(eq),
                    binary=binarize(eq, dark_strokes), dark_strokes=bool(dark_strokes), scale=s)
