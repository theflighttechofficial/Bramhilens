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


@dataclass
class ReadOptions:
    dark_strokes: bool | None = None  # None = auto
    explain_with_llm: bool = False
    return_images: bool = True
    top_k: int = 5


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


def read_image(data: bytes, clf: GlyphClassifier, opt: ReadOptions | None = None) -> dict:
    opt = opt or ReadOptions()
    img = load_image(data)
    enh: Enhanced = enhance(img, opt.dark_strokes)
    H, W = enh.gray.shape
    lines = group_lines(find_boxes(enh.binary))

    flat = [(li, gi, b) for li, line in enumerate(lines) for gi, b in enumerate(line)]
    tiles = np.stack([
        prepare_glyph(enh.gray[p.y:p.y2, p.x:p.x2], enh.dark_strokes)
        for _li, _gi, b in flat for p in [b.pad(max(2, int(0.12 * max(b.w, b.h))), W, H)]
    ]) if flat else np.zeros((0, 48, 48), np.float32)
    preds = clf.predict(tiles, top_k=opt.top_k)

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
            is_hidden = p.confidence < NOISE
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
