"""Synthetic Tamil-Brahmi carving generator.

Renders glyphs with Noto Sans Brahmi and simulates chiselled stone: relief shading
under a random light, stone texture, erosion, cracks, lichen stains, blur and
perspective. Used for classifier training and for demo inscriptions.
"""
from __future__ import annotations

from functools import lru_cache
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

FONT_PATH = Path(__file__).resolve().parent.parent / "assets" / "fonts" / "NotoSansBrahmi.ttf"


@lru_cache(maxsize=8)
def _font(size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(str(FONT_PATH), size, layout_engine=ImageFont.Layout.RAQM)


def render_mask(text: str, size: int = 96) -> np.ndarray:
    """Render text as a tight float mask in [0, 1]."""
    font = _font(size)
    canvas = Image.new("L", (size * max(2, len(text) * 2), size * 3), 0)
    ImageDraw.Draw(canvas).text((size // 2, size), text, fill=255, font=font)
    arr = np.asarray(canvas)
    ys, xs = np.nonzero(arr)
    if len(xs) == 0:
        return np.zeros((8, 8), np.float32)
    arr = arr[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    return arr.astype(np.float32) / 255.0


def stone_texture(h: int, w: int, rng: np.random.Generator) -> np.ndarray:
    """Multi-octave value noise in [0, 1]."""
    tex = np.zeros((h, w), np.float32)
    amp = 1.0
    for octave in (4, 8, 16, 32, 64):
        small = rng.random((max(2, h * octave // 256 + 2), max(2, w * octave // 256 + 2))).astype(np.float32)
        tex += amp * cv2.resize(small, (w, h), interpolation=cv2.INTER_CUBIC)
        amp *= 0.55
    tex += 0.35 * rng.random((h, w)).astype(np.float32)  # grain
    tex -= tex.min()
    return tex / max(tex.max(), 1e-6)


def _vary_stroke(mask: np.ndarray, rng: np.random.Generator) -> np.ndarray:
    k = int(rng.integers(1, 4))
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k * 2 + 1, k * 2 + 1))
    r = rng.random()
    if r < 0.35:
        mask = cv2.dilate(mask, kernel)
    elif r < 0.55:
        mask = cv2.erode(mask, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3)))
    return mask


def _erode_blobs(mask: np.ndarray, rng: np.random.Generator, amount: float) -> np.ndarray:
    """Erase random blobs to imitate weathered, broken strokes."""
    h, w = mask.shape
    holes = np.ones_like(mask)
    for _ in range(int(rng.integers(0, 1 + int(6 * amount)))):
        cx, cy = rng.integers(0, w), rng.integers(0, h)
        r = int(rng.integers(1, max(2, int(min(h, w) * 0.08))))
        cv2.circle(holes, (int(cx), int(cy)), r, 0.0, -1)
    return mask * holes


def _elastic(img: np.ndarray, rng: np.random.Generator, alpha: float, sigma: float) -> np.ndarray:
    h, w = img.shape[:2]
    dx = cv2.GaussianBlur((rng.random((h, w)).astype(np.float32) * 2 - 1), (0, 0), sigma) * alpha
    dy = cv2.GaussianBlur((rng.random((h, w)).astype(np.float32) * 2 - 1), (0, 0), sigma) * alpha
    xs, ys = np.meshgrid(np.arange(w, dtype=np.float32), np.arange(h, dtype=np.float32))
    return cv2.remap(img, xs + dx, ys + dy, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)


def carve(mask: np.ndarray, rng: np.random.Generator, severity: float = 0.5) -> np.ndarray:
    """Turn a glyph mask (float, [0,1]) into a uint8 grayscale stone photo."""
    h, w = mask.shape
    mask = _vary_stroke(mask, rng)
    mask = _erode_blobs(mask, rng, severity)
    mask = _elastic(mask, rng, alpha=2.0 + 4 * severity, sigma=4 + 4 * rng.random())

    depth = cv2.GaussianBlur(mask, (0, 0), 1.0 + 1.5 * rng.random())
    tex = stone_texture(h, w, rng)
    height = 0.35 * severity * tex - depth * (0.8 + 0.6 * rng.random())

    gy, gx = np.gradient(height)
    az = rng.uniform(0, 2 * np.pi)
    el = rng.uniform(np.pi / 8, np.pi / 2.6)
    lx, ly, lz = np.cos(az) * np.cos(el), np.sin(az) * np.cos(el), np.sin(el)
    shade = (-gx * lx - gy * ly + lz * 0.2) * 4.0

    albedo = 0.55 + 0.35 * tex
    img = albedo * (0.6 + 0.4 * np.clip(0.5 + shade, 0, 1.5))
    # Groove occlusion: dark (shadow) or light (chalk / dust filled), chosen at random.
    mode = rng.random()
    if mode < 0.6:
        img -= depth * rng.uniform(0.15, 0.45)
    elif mode < 0.8:
        img += depth * rng.uniform(0.15, 0.40)

    # Lichen / water stains
    for _ in range(int(rng.integers(0, 3))):
        stain = np.zeros((h, w), np.float32)
        cv2.circle(stain, (int(rng.integers(0, w)), int(rng.integers(0, h))),
                   int(rng.integers(h // 8, h // 2)), 1.0, -1)
        stain = cv2.GaussianBlur(stain, (0, 0), h / 10)
        img -= stain * rng.uniform(0.05, 0.25)

    # Cracks
    for _ in range(int(rng.integers(0, 1 + int(3 * severity)))):
        pts = [(int(rng.integers(0, w)), int(rng.integers(0, h)))]
        for _s in range(int(rng.integers(2, 6))):
            x, y = pts[-1]
            pts.append((int(x + rng.integers(-w // 4, w // 4)), int(y + rng.integers(-h // 4, h // 4))))
        crack = np.zeros((h, w), np.float32)
        cv2.polylines(crack, [np.array(pts, np.int32)], False, 1.0, int(rng.integers(1, 3)))
        img -= crack * rng.uniform(0.1, 0.35)

    img = cv2.GaussianBlur(img, (0, 0), 0.3 + 1.2 * rng.random() * severity)
    img += rng.normal(0, 0.02 + 0.04 * severity, img.shape).astype(np.float32)
    img = np.clip(img, 0, 1) ** rng.uniform(0.7, 1.4)
    return (np.clip(img, 0, 1) * 255).astype(np.uint8)


def _perspective(img: np.ndarray, rng: np.random.Generator, amount: float) -> np.ndarray:
    h, w = img.shape[:2]
    j = amount * min(h, w)
    src = np.float32([[0, 0], [w, 0], [w, h], [0, h]])
    dst = src + rng.uniform(-j, j, src.shape).astype(np.float32)
    m = cv2.getPerspectiveTransform(src, dst)
    return cv2.warpPerspective(img, m, (w, h), borderMode=cv2.BORDER_REFLECT)


def synth_glyph(text: str, rng: np.random.Generator, severity: float | None = None) -> np.ndarray:
    """One synthetic carved glyph crop (uint8 grayscale, variable size, some margin)."""
    if severity is None:
        severity = float(rng.uniform(0.1, 1.0))
    mask = render_mask(text, size=int(rng.integers(56, 96)))
    return _carve_crop(mask, rng, severity)


def synth_from_mask(mask: np.ndarray, rng: np.random.Generator, severity: float | None = None) -> np.ndarray:
    """Carve any letter shape (tight mask, float [0, 1] or uint8) — e.g. a real written or carved letter
    from training/real_data.py — into a weathered stone crop, exactly like the font glyphs."""
    if severity is None:
        severity = float(rng.uniform(0.1, 1.0))
    mask = mask.astype(np.float32)
    if mask.max() > 1.0:
        mask = mask / 255.0
    s = int(rng.integers(56, 96)) / max(mask.shape)
    mask = cv2.resize(mask, (max(4, int(mask.shape[1] * s)), max(4, int(mask.shape[0] * s))), interpolation=cv2.INTER_LINEAR)
    return _carve_crop(mask, rng, severity)


def _carve_crop(mask: np.ndarray, rng: np.random.Generator, severity: float) -> np.ndarray:
    # random aspect squeeze and rotation
    sx, sy = rng.uniform(0.8, 1.2), rng.uniform(0.8, 1.2)
    mask = cv2.resize(mask, (max(4, int(mask.shape[1] * sx)), max(4, int(mask.shape[0] * sy))))
    pad = int(max(mask.shape) * rng.uniform(0.12, 0.35))
    mask = cv2.copyMakeBorder(mask, pad, pad, pad, pad, cv2.BORDER_CONSTANT, value=0)
    ang = rng.uniform(-10, 10)
    m = cv2.getRotationMatrix2D((mask.shape[1] / 2, mask.shape[0] / 2), ang, 1.0)
    mask = cv2.warpAffine(mask, m, (mask.shape[1], mask.shape[0]))
    img = carve(mask, rng, severity)
    img = _perspective(img, rng, 0.06 * severity)
    # random crop jitter (imperfect segmentation boxes)
    h, w = img.shape
    t, l = int(rng.integers(0, max(1, pad // 2))), int(rng.integers(0, max(1, pad // 2)))
    b, r = h - int(rng.integers(0, max(1, pad // 2))), w - int(rng.integers(0, max(1, pad // 2)))
    return img[t:b, l:r]


def _render_line(text: str, rng: np.random.Generator, glyph_px: int) -> np.ndarray:
    """Render one line akshara by akshara with carver-like spacing and baseline wobble."""
    from .script import split_aksharas

    units = split_aksharas(text)
    masks = []
    for u in units:
        if u == " ":
            masks.append(None)
            continue
        m = render_mask(u, size=glyph_px)
        masks.append(m)
    height = max(m.shape[0] for m in masks if m is not None) + glyph_px // 2
    pieces = []
    for m in masks:
        if m is None:
            pieces.append(np.zeros((height, int(glyph_px * rng.uniform(0.5, 0.8))), np.float32))
            continue
        col = np.zeros((height, m.shape[1]), np.float32)
        y0 = (height - m.shape[0]) // 2 + int(rng.integers(-glyph_px // 12, glyph_px // 12 + 1))
        y0 = min(max(0, y0), height - m.shape[0])
        col[y0:y0 + m.shape[0]] = m
        pieces.append(col)
        pieces.append(np.zeros((height, int(glyph_px * rng.uniform(0.15, 0.32))), np.float32))
    return np.hstack(pieces[:-1]) if pieces else np.zeros((height, 8), np.float32)


def synth_inscription(words: list[str], rng: np.random.Generator, severity: float = 0.4,
                      glyph_px: int = 80) -> np.ndarray:
    """Render a multi-line synthetic inscription panel (uint8 grayscale)."""
    lines = [_render_line(w, rng, glyph_px) for w in words]
    gap = glyph_px // 2
    width = max(l.shape[1] for l in lines) + 2 * glyph_px
    height = sum(l.shape[0] for l in lines) + gap * (len(lines) - 1) + 2 * glyph_px
    mask = np.zeros((height, width), np.float32)
    y = glyph_px
    for l in lines:
        x = glyph_px
        mask[y:y + l.shape[0], x:x + l.shape[1]] = np.maximum(mask[y:y + l.shape[0], x:x + l.shape[1]], l)
        y += l.shape[0] + gap
    img = carve(mask, rng, severity)
    return _perspective(img, rng, 0.02 * severity)
