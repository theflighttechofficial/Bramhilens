"""Thorough reading: rotation used for re-reading unsure letters, and reading a photo both ways."""
from pathlib import Path

import numpy as np
import pytest

ROOT = Path(__file__).resolve().parents[2]


def test_rotate_tile_simple_cases():
    from kalmozhi.recognize.tta import rotate_tile
    t = np.random.default_rng(0).random((48, 48)).astype(np.float32)
    assert np.abs(rotate_tile(t, 0) - t).max() < 1e-6
    # +90°: output (x, y) samples the source at (y, 47 - x), i.e. a clockwise quarter turn
    assert np.abs(rotate_tile(t, 90) - np.rot90(t, k=-1)).max() < 1e-5


def test_thorough_only_rereads_unsure_tiles():
    from kalmozhi.recognize.classifier import GlyphClassifier
    from kalmozhi.recognize.tta import THOROUGH_SURE
    clf = GlyphClassifier()
    if not clf.ready:
        pytest.skip("model not trained")
    from kalmozhi.script import tamil_to_brahmi
    from kalmozhi.synth import synth_glyph
    from kalmozhi.vision.normalize import prepare_glyph
    rng = np.random.default_rng(5)
    tiles = np.stack([prepare_glyph(synth_glyph(tamil_to_brahmi(t), rng, 0.4), None) for t in "கசடதபறயரலவ"])
    fast = clf.predict(tiles)
    thorough = clf.predict(tiles, thorough=True)
    assert any(f.confidence >= THOROUGH_SURE for f in fast)
    for f, t in zip(fast, thorough):
        if f.confidence >= THOROUGH_SURE or f.noise >= THOROUGH_SURE:
            assert (f.label, round(f.confidence, 6)) == (t.label, round(t.confidence, 6))


def test_thorough_reads_light_letter_stone_both_ways():
    from kalmozhi.pipeline import ReadOptions, read_image
    from kalmozhi.recognize.classifier import GlyphClassifier
    clf = GlyphClassifier()
    if not clf.ready:
        pytest.skip("model not trained")
    data = (ROOT / "app" / "public" / "samples" / "sample-3.jpg").read_bytes()  # light letters on grey stone
    r = read_image(data, clf, ReadOptions(return_images=False, thorough=True))
    assert r["dark_strokes"] is False
    assert "அதிட்டானம்" in r["text"]["tamil"], r["text"]["tamil"]
