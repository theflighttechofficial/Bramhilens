import warnings

import pytest

from kalmozhi.script import GLYPHS, LABELS, brahmi_to_iso, brahmi_to_tamil, tamil_to_brahmi
from kalmozhi.text.glossary import find_terms


def test_inventory_size_and_unique():
    assert len(GLYPHS) == 189
    assert len(set(LABELS)) == len(LABELS)
    assert len({g.brahmi for g in GLYPHS}) == len(GLYPHS)


@pytest.mark.parametrize("word", ["கணிய் நந்தி", "பளிய் கொடுபிதொன்", "மகன் ஊர் வணிகன்", "ழ ள ற ன"])
def test_round_trip(word):
    b = tamil_to_brahmi(word)
    assert brahmi_to_tamil(b) == word


def test_every_glyph_round_trips():
    for g in GLYPHS:
        assert brahmi_to_tamil(g.brahmi) == g.tamil, g.label
        assert tamil_to_brahmi(g.tamil) == g.brahmi, g.label


def test_iso():
    assert brahmi_to_iso(tamil_to_brahmi("கணிய் நந்தி")) == "kaṇiy nanti"


def test_matches_aksharamukha():
    ak = pytest.importorskip("aksharamukha.transliterate")
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        for word in ["கணிய் நந்தி", "மகன் தந்தை", "ஊர் வணிகன்", "பாண்டியன்"]:
            assert tamil_to_brahmi(word) == ak.process("Tamil", "TamilBrahmi", word), word


def test_glossary_hits():
    terms = find_terms("கணிய் நந்தி பளி கொடுபிதோன்")
    found = {t["iso"] for t in terms}
    assert "kaṇiy" in found
    assert "koṭupitōṉ" in found
    assert any(t["category"] == "place" for t in terms)
