"""Write Python reference outputs used by app/tests/parity.test.ts (browser engine vs Python).

Usage: python training/make_parity_fixtures.py app/tests/fixtures
"""
import json
import sys
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))
from kalmozhi.script import tamil_to_brahmi  # noqa: E402
from kalmozhi.synth import synth_inscription  # noqa: E402
from kalmozhi.vision.enhance import _resize, enhance  # noqa: E402
from kalmozhi.vision.normalize import prepare_glyph  # noqa: E402
from kalmozhi.vision.segment import find_boxes, group_lines  # noqa: E402
from kalmozhi.recognize.tta import rotate_tile  # noqa: E402

import onnxruntime as ort  # noqa: E402

# reference network: the shipped ONNX model (the app's glyphnet.json/bin are exported from the same weights)
session = ort.InferenceSession(str(ROOT / "backend" / "models" / "glyphnet.onnx"), providers=["CPUExecutionProvider"])

out = Path(sys.argv[1] if len(sys.argv) > 1 else "app/tests/fixtures")
out.mkdir(parents=True, exist_ok=True)
phrases = [("கணிய் நந்தி", "மகன்"), ("வணிகன் மகன்", "ஈத்த பளி"), ("ஊர் அதிட்டானம்", "செய்த"), ("இளங்கொ மகன்", "கொடுபித பளி")]
meta = []
for i, (a, b) in enumerate(phrases * 2):
    rng = np.random.default_rng(100 + i)
    img = synth_inscription([tamil_to_brahmi(a), tamil_to_brahmi(b)], rng, severity=0.3 if i < 4 else 0.6)
    img = cv2.imdecode(cv2.imencode(".jpg", img)[1], 1)
    small, _ = _resize(img)
    gray = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY)
    e = enhance(img)
    lines = group_lines(find_boxes(e.binary))
    H, W = e.gray.shape
    tiles = []
    for line in lines:
        for bx in line:
            p = bx.pad(max(2, int(0.12 * max(bx.w, bx.h))), W, H)
            tiles.append(prepare_glyph(e.gray[p.y:p.y2, p.x:p.x2], e.dark_strokes))
    gray.tofile(out / f"{i}_gray.u8")
    e.gray.tofile(out / f"{i}_enh.u8")
    e.binary.tofile(out / f"{i}_bin.u8")
    t = np.array(tiles, np.float32) if tiles else np.zeros((0, 48, 48), np.float32)
    t.tofile(out / f"{i}_tiles.f32")
    # classifier reference: ONNX logits for these tiles, and the tiles turned +6° for thorough mode
    logits = session.run(None, {"tile": t[:, None]})[0] if len(t) else np.zeros((0, 1), np.float32)
    logits.astype(np.float32).tofile(out / f"{i}_logits.f32")
    (np.stack([rotate_tile(x, 6) for x in t]) if len(t) else t).astype(np.float32).tofile(out / f"{i}_rot6.f32")
    meta.append({"i": i, "w": W, "h": H, "dark": e.dark_strokes, "lines": [[b.to_list() for b in l] for l in lines]})
(out / "meta.json").write_text(json.dumps(meta))
print(f"{len(meta)} fixtures -> {out}")
