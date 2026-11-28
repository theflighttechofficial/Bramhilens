import json
import sys
from pathlib import Path

import numpy as np
import pytest

ROOT = Path(__file__).resolve().parents[2]


def test_web_model_matches_labels():
    spec_path = ROOT / "app" / "public" / "model" / "glyphnet.json"
    if not spec_path.exists():
        pytest.skip("web model not exported")
    from kalmozhi.script import LABELS
    spec = json.loads(spec_path.read_text(encoding="utf-8"))
    assert spec["labels"] == LABELS
    n = np.fromfile(ROOT / "app" / "public" / "model" / "glyphnet.bin", dtype="<f4").size
    last = spec["layers"][-1]
    assert last["type"] == "linear" and last["out"] == len(LABELS)
    assert last["b"] + last["out"] == n  # weights fully consumed


def test_pipeline_marks_faint_glyphs(tmp_path):
    torch = pytest.importorskip("torch")  # noqa: F841
    sys.path.insert(0, str(ROOT / "training"))
    import cv2
    from kalmozhi.pipeline import ReadOptions, read_image
    from kalmozhi.recognize.classifier import GlyphClassifier
    from kalmozhi.script import tamil_to_brahmi
    from kalmozhi.synth import synth_inscription
    clf = GlyphClassifier()
    if not clf.ready:
        pytest.skip("model not trained")
    img = synth_inscription([tamil_to_brahmi("கணிய் நந்தி")], np.random.default_rng(3), severity=0.3)
    r = read_image(cv2.imencode(".jpg", img)[1].tobytes(), clf, ReadOptions(return_images=False))
    glyphs = [g for line in r["lines"] for g in line["glyphs"]]
    assert all("hidden" in g for g in glyphs)
    assert r["stats"]["glyphs"] + r["stats"]["hidden"] == len(glyphs)
    from difflib import SequenceMatcher
    got = r["text"]["tamil"].replace(" ", "")
    assert SequenceMatcher(None, got, "கணிய்நந்தி").ratio() >= 0.7, got
