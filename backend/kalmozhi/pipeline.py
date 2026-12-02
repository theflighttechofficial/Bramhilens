"""End-to-end reading pipeline: image bytes -> structured reading."""
from __future__ import annotations

import base64
from dataclasses import dataclass

import cv2
import numpy as np

from .recognize.classifier import GlyphClassifier
from .script import BY_LABEL, brahmi_to_iso, brahmi_to_tamil
from .text.explain import llm_explain, rule_based
from .vision.enhance import Enhanced, enhance, load_image
from .vision.normalize import prepare_glyph
from .vision.segment import find_boxes, group_lines, word_breaks

UNCERTAIN = 0.45  # glyphs below this confidence are flagged
NOISE = 0.3  # below this a mark is hidden from the text (stain, pit, crack) — same as the web app
# Thorough mode with automatic polarity reads the photo both ways (dark strokes and light strokes) and keeps the
# other reading when it is clearly more letter-like. Same value as POLARITY_JUDGE_MARGIN in app/src/engine/client.ts.
POLARITY_JUDGE_MARGIN = 0.3
JUDGE_SAMPLE = 24  # the other reading is judged on at most this many boxes, evenly spaced (keeps it quick)


@dataclass
class ReadOptions:
    dark_strokes: bool | None = None  # None = auto
    explain_with_llm: bool = False
    return_images: bool = True
    top_k: int = 5
    thorough: bool = False  # both stroke polarities when automatic, and unsure letters re-read turned ±6°


def _png_b64(img: np.ndarray, max_side: int = 1200) -> str:
    h, w = img.shape[:2]
    s = min(1.0, max_side / max(h, w))
    if s < 1:
        img = cv2.resize(img, (int(w * s), int(h * s)), interpolation=cv2.INTER_AREA)
    ok, buf = cv2.imencode(".jpg", img, [cv2.IMWRITE_JPEG_QUALITY, 85])
    return "data:image/jpeg;base64," + base64.b64encode(buf.tobytes()).decode()


def _glyph_info(label: str) -> dict:
    g = BY_LABEL.get(label)
    if not g:
        return {"label": label, "brahmi": "?", "tamil": "?", "iso": "?"}
    return {"label": g.label, "brahmi": g.brahmi, "tamil": g.tamil, "iso": g.iso}


def _segment(enh: Enhanced):
    H, W = enh.gray.shape
    lines = group_lines(find_boxes(enh.binary))
    flat = [b for line in lines for b in line]
    tiles = np.stack([
        prepare_glyph(enh.gray[p.y:p.y2, p.x:p.x2], enh.dark_strokes)
        for b in flat for p in [b.pad(max(2, int(0.12 * max(b.w, b.h))), W, H)]
    ]) if flat else np.zeros((0, 48, 48), np.float32)
    return lines, tiles


def judge_sample(n: int) -> list[int]:
    """Evenly spaced indices of at most JUDGE_SAMPLE boxes (same rule as judgeSample in client.ts)."""
    return list(range(n)) if n <= JUDGE_SAMPLE else [i * n // JUDGE_SAMPLE for i in range(JUDGE_SAMPLE)]


def letter_likeness(preds) -> float:
    """How much a reading looks like letters rather than texture: mean (best letter − noise) over its boxes."""
    return float(np.mean([p.confidence - p.noise for p in preds])) if preds else -1.0


def read_image(data: bytes, clf: GlyphClassifier, opt: ReadOptions | None = None) -> dict:
    opt = opt or ReadOptions()
    img = load_image(data)
    enh: Enhanced = enhance(img, opt.dark_strokes)
    lines, tiles = _segment(enh)
    preds = clf.predict(tiles, top_k=opt.top_k)
    if opt.thorough and opt.dark_strokes is None and clf.ready:
        # read it the other way too (judged on a sample of its boxes); keep whichever looks more like letters
        other = enhance(img, not enh.dark_strokes)
        o_lines, o_tiles = _segment(other)
        sample = clf.predict(o_tiles[judge_sample(len(o_tiles))], top_k=1) if len(o_tiles) else []
        if sample and letter_likeness(sample) - letter_likeness(preds) >= POLARITY_JUDGE_MARGIN:
            enh, lines, tiles = other, o_lines, o_tiles
    if opt.thorough:
        preds = clf.predict(tiles, top_k=opt.top_k, thorough=True)  # unsure letters re-read turned ±6°
    H, W = enh.gray.shape

    out_lines, brahmi_parts, marked_parts, confs, hidden = [], [], [], [], 0
    k = 0
    for li, line in enumerate(lines):
        breaks = word_breaks(line)
        glyphs, b_line, m_line = [], "", ""
        pending = False
        for gi, box in enumerate(line):
            p = preds[k]
            k += 1
            info = _glyph_info(p.label)
            # hidden: the model calls it "not a letter", or it is too unsure to count
            is_hidden = p.confidence < NOISE or p.noise > p.confidence
            glyphs.append({
                **info,
                "bbox": [round(v / enh.scale) for v in box.to_list()],
                "bbox_view": box.to_list(),
                "confidence": round(p.confidence, 4),
                "uncertain": p.confidence < UNCERTAIN,
                "hidden": is_hidden,
                "alternatives": [{**_glyph_info(l), "confidence": round(c, 4)} for l, c in p.alternatives],
                "word_end": breaks[gi],
            })
            if is_hidden:
                hidden += 1
                pending = pending or breaks[gi]
                continue
            confs.append(p.confidence)
            sep = " " if pending and b_line else ""
            b_line += sep + info["brahmi"]
            m_line += sep + info["tamil"] + ("[?]" if p.confidence < UNCERTAIN else "")
            pending = breaks[gi]
        out_lines.append({"index": li, "glyphs": glyphs})
        if b_line.strip():
            brahmi_parts.append(b_line.strip())
            marked_parts.append(m_line.strip())

    brahmi = "\n".join(brahmi_parts)
    tamil = brahmi_to_tamil(brahmi)
    iso = brahmi_to_iso(brahmi)
    mean_conf = float(np.mean(confs)) if confs else 0.0
    explanation = rule_based(tamil, mean_conf)
    if opt.explain_with_llm:
        explanation["llm"] = llm_explain(brahmi, tamil, iso, "\n".join(marked_parts), explanation["terms"])

    result = {
        "model_ready": clf.ready,
        "image_size": [W, H],
        "scale": enh.scale,
        "dark_strokes": enh.dark_strokes,
        "lines": out_lines,
        "text": {"brahmi": brahmi, "tamil": tamil, "iso": iso, "marked": "\n".join(marked_parts)},
        "stats": {"glyphs": len(confs), "mean_confidence": round(mean_conf, 4),
                  "uncertain": int(sum(c < UNCERTAIN for c in confs)), "hidden": hidden},
        "explanation": explanation,
    }
    if opt.return_images:
        result["images"] = {
            "original": _png_b64(enh.original),
            "enhanced": _png_b64(enh.gray),
            "relief": _png_b64(enh.relief),
            "binary": _png_b64(enh.binary),
        }
    return result


def crop_glyph_png(data: bytes, bbox: list[int]) -> bytes:
    """Crop a glyph from the original upload (bbox in original-image pixels) for correction storage."""
    img = load_image(data)
    x, y, w, h = bbox
    crop = img[max(0, y):y + h, max(0, x):x + w]
    ok, buf = cv2.imencode(".png", crop)
    return buf.tobytes()
