"""Small glossary of words that recur in early Tamil (Tamil-Brahmi) cave inscriptions.

Entries are matched against the modern-Tamil transcription. Forms are deliberately
loose (no long/short e/o distinction, optional final pulli) because early orthography
varies. Meanings are short general glosses for orientation, not scholarly readings.
"""
from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass


@dataclass(frozen=True)
class Entry:
    forms: tuple[str, ...]  # modern Tamil spellings to match
    iso: str
    meaning: str
    category: str  # place | donation | kinship | title | occupation | polity | verb


GLOSSARY: list[Entry] = [
    Entry(("பளி", "பள்ளி", "பாளி"), "paḷi / paḷḷi", "rock-cut bed or shelter for ascetics; later 'monastery'", "place"),
    Entry(("அதிட்டானம்", "அதிட்டனம்"), "atiṭṭāṉam", "seat, abode (Prakrit adhiṣṭhāna)", "place"),
    Entry(("கொடுபிதோன்", "கொடுபித்தோன்", "கொடுபிதவன்"), "koṭupitōṉ", "the one who caused (it) to be given — the donor", "donation"),
    Entry(("கொடுபித", "கொடுப்பித"), "koṭupita", "caused to be given", "donation"),
    Entry(("ஈத்த", "ஈதா", "ஈத"), "ītta", "gave, donated", "donation"),
    Entry(("ஈத்தாவன்", "ஈதாவன்"), "īttāvaṉ", "he who gave", "donation"),
    Entry(("செய்த", "செய்தா", "செயித"), "ceyta", "made, carved", "verb"),
    Entry(("செய்தான்", "செய்தோன்"), "ceytāṉ", "he made", "verb"),
    Entry(("அறுபித", "அறுப்பித"), "aṟupita", "caused (the bed) to be cut", "verb"),
    Entry(("மகன்", "மகன"), "makaṉ", "son", "kinship"),
    Entry(("மகள்",), "makaḷ", "daughter", "kinship"),
    Entry(("தந்தை", "தந்தய்"), "tantai", "father", "kinship"),
    Entry(("ஊர்", "ஊர"), "ūr", "village, settlement", "place"),
    Entry(("வணிகன்", "வணிகன"), "vaṇikaṉ", "merchant", "occupation"),
    Entry(("நிகம", "நிகமத்தோர்"), "nikama", "merchant guild (Prakrit nigama)", "occupation"),
    Entry(("கணிய்", "கணி"), "kaṇiy", "title for a learned ascetic / teacher", "title"),
    Entry(("அந்தை",), "antai", "honorific suffix for a respected person", "title"),
    Entry(("இளங்கோ", "இளங்கொ"), "iḷaṅkō", "prince, junior king", "polity"),
    Entry(("கோ", "கொ"), "kō", "king", "polity"),
    Entry(("சேரல்", "சேரலாதன்", "சேர"), "cēral", "Chera ruler", "polity"),
    Entry(("பாண்டியன்", "பாணடியன்"), "pāṇṭiyaṉ", "Pandya ruler", "polity"),
    Entry(("உபாசன்", "உபசன்"), "upācaṉ", "lay devotee (Prakrit upāsaka)", "title"),
    Entry(("அமணன்",), "amaṇaṉ", "Jaina monk (Prakrit śramaṇa)", "title"),
    Entry(("முழ", "முழாகை"), "muḻa", "cave (cf. muḻai)", "place"),
]


def _norm(s: str) -> str:
    s = unicodedata.normalize("NFC", s)
    s = s.replace("ே", "ெ").replace("ோ", "ொ").replace("ஏ", "எ").replace("ஓ", "ஒ")
    s = re.sub("்", "", s)  # pulli marking varies across early inscriptions
    return s


_INDEX = [(_norm(f), e) for e in GLOSSARY for f in e.forms]
_INDEX.sort(key=lambda t: -len(t[0]))


def find_terms(tamil_text: str) -> list[dict]:
    """Return glossary hits with their character span in the normalized text."""
    norm = _norm(tamil_text)
    hits, taken = [], [False] * len(norm)
    for form, e in _INDEX:
        if len(form) < 2:
            continue
        for m in re.finditer(re.escape(form), norm):
            if any(taken[m.start():m.end()]):
                continue
            for k in range(m.start(), m.end()):
                taken[k] = True
            hits.append({"form": form, "iso": e.iso, "meaning": e.meaning, "category": e.category,
                         "start": m.start(), "end": m.end()})
    return sorted(hits, key=lambda h: h["start"])
