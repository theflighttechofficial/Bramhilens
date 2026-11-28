"""Generate app assets: icons, sample stones, hero image, social card, pipeline illustrations.

Usage:
    python training/make_assets.py            # writes into app/public/
    python training/make_assets.py --steps    # also renders the 4 pipeline step images (needs the model)
    python training/make_assets.py --native   # also writes Android launcher icons/splash and iOS app icon/splash
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))
from kalmozhi.script import tamil_to_brahmi  # noqa: E402
from kalmozhi.synth import carve, render_mask, synth_inscription  # noqa: E402

PUB = ROOT / "app" / "public"
FONT_TA = ROOT / "backend" / "assets" / "fonts" / "NotoSansTamil.ttf"
FONT_UI = ROOT / "backend" / "assets" / "fonts" / "IBMPlexSans-SemiBold.ttf"
FONT_DISPLAY = ROOT / "backend" / "assets" / "fonts" / "Fraunces-Bold.ttf"


def sandstone(gray: np.ndarray, tint=(214, 190, 150)) -> np.ndarray:
    """Colourise a grayscale stone image with a warm sandstone tint (BGR)."""
    g = gray.astype(np.float32) / 255.0
    t = np.array(tint[::-1], np.float32) / 255.0
    out = np.clip(g[..., None] * t * 1.25, 0, 1)
    return (out * 255).astype(np.uint8)


def icon(size: int, maskable: bool) -> Image.Image:
    rng = np.random.default_rng(11)
    s = 1024
    glyph = render_mask(tamil_to_brahmi("க"), size=240 * s // 512)
    pad = int(s * (0.30 if maskable else 0.24))
    m = np.zeros((s, s), np.float32)
    gh, gw = glyph.shape
    scale = (s - 2 * pad) / max(gh, gw)
    glyph = cv2.resize(glyph, (int(gw * scale), int(gh * scale)))
    y0, x0 = (s - glyph.shape[0]) // 2, (s - glyph.shape[1]) // 2
    m[y0:y0 + glyph.shape[0], x0:x0 + glyph.shape[1]] = glyph
    k = 9 * s // 512
    m = cv2.dilate(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k)))
    stone = carve(m, rng, severity=0.15)
    stone = cv2.normalize(stone, None, 70, 235, cv2.NORM_MINMAX)
    col = sandstone(stone, (205, 178, 136))
    img = Image.fromarray(cv2.cvtColor(col, cv2.COLOR_BGR2RGB))
    d = ImageDraw.Draw(img)
    r = int(s * 0.045)
    cx, cy = int(s * (0.74 if not maskable else 0.70)), int(s * (0.26 if not maskable else 0.30))
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(168, 50, 31))
    if not maskable:
        mask = Image.new("L", (s, s), 0)
        ImageDraw.Draw(mask).rounded_rectangle([0, 0, s - 1, s - 1], radius=int(s * 0.22), fill=255)
        img.putalpha(mask)
    return img.resize((size, size), Image.LANCZOS)


def stone_photo(words: list[str], seed: int, severity: float, chalk: bool = False) -> np.ndarray:
    rng = np.random.default_rng(seed)
    g = synth_inscription([tamil_to_brahmi(w) for w in words], rng, severity=severity, glyph_px=88)
    if chalk:
        g = cv2.normalize(g, None, 40, 220, cv2.NORM_MINMAX)
    col = sandstone(g, (200, 182, 150) if seed % 2 else (190, 170, 140))
    noise = rng.normal(0, 4, col.shape).astype(np.float32)
    return np.clip(col.astype(np.float32) + noise, 0, 255).astype(np.uint8)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--steps", action="store_true")
    ap.add_argument("--native", action="store_true")
    a = ap.parse_args()
    (PUB / "icons").mkdir(parents=True, exist_ok=True)
    (PUB / "samples").mkdir(parents=True, exist_ok=True)
    (PUB / "screens").mkdir(parents=True, exist_ok=True)

    def q(im: Image.Image) -> Image.Image:
        return im.quantize(colors=96, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE)
    q(icon(192, False)).save(PUB / "icons" / "icon-192.png", optimize=True)
    q(icon(512, False)).save(PUB / "icons" / "icon-512.png", optimize=True)
    q(icon(512, True)).save(PUB / "icons" / "maskable-512.png", optimize=True)
    icon(180, True).convert("RGB").save(PUB / "icons" / "apple-touch-icon.png")
    icon(64, False).save(PUB / "icons" / "favicon-64.png")

    samples = [
        (["கணிய் நந்தி", "ஆசிரியகு"], 3, 0.30, False),
        (["வணிகன் மகன்", "ஈத்த பளி"], 7, 0.35, False),
        (["ஊர் அதிட்டானம்", "செய்த"], 12, 0.30, False),
        (["இளங்கொ மகன்", "கொடுபித பளி"], 21, 0.40, False),
        (["அமணன் உபாசன்", "ஈத்த"], 33, 0.65, True),
    ]
    for i, (words, seed, sev, chalk) in enumerate(samples, 1):
        cv2.imwrite(str(PUB / "samples" / f"sample-{i}.jpg"), stone_photo(words, seed, sev, chalk), [cv2.IMWRITE_JPEG_QUALITY, 88])

    hero = stone_photo(["பளிய் கொடுபிதொன்", "கணிய் நந்தி மகன்"], 5, 0.25)
    hero = cv2.resize(hero, (int(hero.shape[1] * 1.6), int(hero.shape[0] * 1.6)), interpolation=cv2.INTER_CUBIC)
    cv2.imwrite(str(PUB / "samples" / "hero.jpg"), hero, [cv2.IMWRITE_JPEG_QUALITY, 84])

    # Social card 1200x630
    bg = cv2.resize(hero, (1200, int(1200 * hero.shape[0] / hero.shape[1])))
    bg = bg[:630] if bg.shape[0] >= 630 else cv2.resize(bg, (1200, 630))
    card = Image.fromarray(cv2.cvtColor((bg * 0.45).astype(np.uint8), cv2.COLOR_BGR2RGB))
    d = ImageDraw.Draw(card)
    from kalmozhi.synth import FONT_PATH as FONT_BRAHMI
    f_big = ImageFont.truetype(str(FONT_DISPLAY), 118)
    f_br = ImageFont.truetype(str(FONT_BRAHMI), 64, layout_engine=ImageFont.Layout.RAQM)
    f_ta = ImageFont.truetype(str(FONT_TA), 40, layout_engine=ImageFont.Layout.RAQM)
    f_d = ImageFont.truetype(str(FONT_DISPLAY), 46)
    f_s = ImageFont.truetype(str(FONT_UI), 30)
    d.text((72, 120), "BrahmiLens", font=f_big, fill=(246, 238, 226))
    d.text((80, 268), tamil_to_brahmi("கல் பேசும்") + "   ", font=f_br, fill=(232, 178, 90))
    d.text((80, 360), "கல்மொழி", font=f_ta, fill=(240, 228, 210))
    tw = d.textlength("கல்மொழி", font=f_ta)
    d.text((80 + tw, 362), "   ·   Read & write Tamil-Brahmi", font=ImageFont.truetype(str(FONT_UI), 36), fill=(240, 228, 210))
    d.text((78, 430), "the script of the oldest Tamil inscriptions", font=f_d, fill=(232, 178, 90))
    d.text((80, 520), "On-device  ·  works offline  ·  Android, iPhone & web  ·  free", font=f_s, fill=(220, 210, 196))
    card.save(PUB / "og-image.jpg", quality=86)

    if a.native:
        native_assets()
    if a.steps:
        render_steps(stone_photo(["கணிய் நந்தி", "ஆசிரியகு"], 3, 0.30))
    print("assets written to", PUB)


def splash(w: int, h: int) -> Image.Image:
    """Dark basalt launch screen with the icon and the BrahmiLens wordmark."""
    img = Image.new("RGB", (w, h), (27, 23, 20))
    d = ImageDraw.Draw(img)
    side = int(min(w, h) * 0.26)
    ic = icon(max(side, 64), False)
    cx, cy = w // 2, int(h * 0.46)
    img.paste(ic, (cx - side // 2, cy - side // 2), ic)
    font = ImageFont.truetype(str(FONT_DISPLAY), max(14, int(side * 0.30)))
    text = "BrahmiLens"
    tw = d.textlength(text, font=font)
    d.text((cx - tw / 2, cy + side // 2 + int(side * 0.14)), text, font=font, fill=(243, 235, 222))
    return img


def native_assets() -> None:
    """Launcher icons and splash screens for the Capacitor Android and iOS projects."""
    res = ROOT / "app" / "android" / "app" / "src" / "main" / "res"
    full = icon(1024, True).convert("RGB")  # full-bleed stone, glyph inside the safe zone
    rounded = icon(1024, False)
    stone_rgb = tuple(int(v) for v in np.asarray(full).reshape(-1, 3).mean(0))
    if res.exists():
        for dens, px in {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}.items():
            out = res / f"mipmap-{dens}"
            out.mkdir(exist_ok=True)
            rounded.resize((px, px), Image.LANCZOS).save(out / "ic_launcher.png")
            circ = full.resize((px, px), Image.LANCZOS).convert("RGBA")
            mask = Image.new("L", (px * 4, px * 4), 0)
            ImageDraw.Draw(mask).ellipse([0, 0, px * 4 - 1, px * 4 - 1], fill=255)
            circ.putalpha(mask.resize((px, px), Image.LANCZOS))
            circ.save(out / "ic_launcher_round.png")
            fg = int(px * 108 / 48)
            full.resize((fg, fg), Image.LANCZOS).save(out / "ic_launcher_foreground.png")
        (res / "values" / "ic_launcher_background.xml").write_text(
            '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n'
            f'    <color name="ic_launcher_background">#{stone_rgb[0]:02X}{stone_rgb[1]:02X}{stone_rgb[2]:02X}</color>\n</resources>\n')
        sizes = {"mdpi": (320, 480), "hdpi": (480, 800), "xhdpi": (720, 1280), "xxhdpi": (960, 1600), "xxxhdpi": (1280, 1920)}
        for dens, (w, h) in sizes.items():
            splash(w, h).save(res / f"drawable-port-{dens}" / "splash.png", optimize=True)
            splash(h, w).save(res / f"drawable-land-{dens}" / "splash.png", optimize=True)
        splash(480, 320).save(res / "drawable" / "splash.png", optimize=True)
        print("android icons + splash written")
    ios = ROOT / "app" / "ios" / "App" / "App" / "Assets.xcassets"
    if ios.exists():
        full.save(ios / "AppIcon.appiconset" / "AppIcon-512@2x.png")
        big = splash(2732, 2732)
        for name in ["splash-2732x2732.png", "splash-2732x2732-1.png", "splash-2732x2732-2.png"]:
            big.save(ios / "Splash.imageset" / name, optimize=True)
        print("ios icon + splash written")


def render_steps(photo_bgr: np.ndarray) -> None:
    from kalmozhi.pipeline import ReadOptions, read_image
    from kalmozhi.recognize.classifier import GlyphClassifier
    from kalmozhi.vision.enhance import enhance

    data = cv2.imencode(".jpg", photo_bgr)[1].tobytes()
    e = enhance(photo_bgr)
    r = read_image(data, GlyphClassifier(), ReadOptions(return_images=False))
    out = PUB / "screens"
    crop = lambda im: im  # noqa: E731
    cv2.imwrite(str(out / "step-1.jpg"), crop(photo_bgr), [cv2.IMWRITE_JPEG_QUALITY, 85])
    cv2.imwrite(str(out / "step-2.jpg"), crop(e.gray), [cv2.IMWRITE_JPEG_QUALITY, 85])
    cv2.imwrite(str(out / "step-3.jpg"), crop(255 - e.binary), [cv2.IMWRITE_JPEG_QUALITY, 85])
    vis = Image.fromarray(cv2.cvtColor(e.gray, cv2.COLOR_GRAY2RGB))
    d = ImageDraw.Draw(vis)
    f = ImageFont.truetype(str(FONT_TA), 30, layout_engine=ImageFont.Layout.RAQM)
    for line in r["lines"]:
        for g in line["glyphs"]:
            x, y, w, h = g["bbox_view"]
            c = (134, 181, 82) if g["confidence"] >= 0.75 else (227, 164, 60) if g["confidence"] >= 0.45 else (239, 95, 65)
            d.rounded_rectangle([x, y, x + w, y + h], radius=6, outline=c, width=3)
            d.text((x + w / 2, y - 6), g["tamil"], font=f, fill=(255, 255, 255), anchor="ms", stroke_width=3, stroke_fill=(20, 16, 12))
    vis.save(out / "step-4.jpg", quality=86)


if __name__ == "__main__":
    main()
