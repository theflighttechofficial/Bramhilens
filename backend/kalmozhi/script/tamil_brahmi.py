"""Tamil-Brahmi glyph inventory.

Defines the akshara-level class set used by the recognizer and the mapping between
class labels, Brahmi Unicode, modern Tamil and ISO 15919 romanization.

Class label format:
    vowel classes:      "V:a", "V:aa", ...
    consonant classes:  "k:a", "k:aa", "k:i", ..., "k:_"  ("_" = pulli / virama)
"""
from __future__ import annotations

from dataclasses import dataclass, asdict

# --- Consonants -----------------------------------------------------------------
# key, Tamil letter, Brahmi codepoint, ISO 15919
CONSONANTS: list[tuple[str, str, int, str]] = [
    ("k", "க", 0x11013, "k"),
    ("ng", "ங", 0x11017, "ṅ"),
    ("c", "ச", 0x11018, "c"),
    ("ny", "ஞ", 0x1101C, "ñ"),
    ("tt", "ட", 0x1101D, "ṭ"),
    ("nn", "ண", 0x11021, "ṇ"),
    ("t", "த", 0x11022, "t"),
    ("n", "ந", 0x11026, "n"),
    ("p", "ப", 0x11027, "p"),
    ("m", "ம", 0x1102B, "m"),
    ("y", "ய", 0x1102C, "y"),
    ("r", "ர", 0x1102D, "r"),
    ("l", "ல", 0x1102E, "l"),
    ("v", "வ", 0x1102F, "v"),
    ("zh", "ழ", 0x11035, "ḻ"),  # BRAHMI LETTER OLD TAMIL LLLA
    ("ll", "ள", 0x11034, "ḷ"),  # BRAHMI LETTER LLA
    ("rr", "ற", 0x11036, "ṟ"),  # BRAHMI LETTER OLD TAMIL RRA
    ("nnn", "ன", 0x11037, "ṉ"),  # BRAHMI LETTER OLD TAMIL NNNA
]

# --- Vowels ---------------------------------------------------------------------
# key, Tamil independent, Tamil sign, Brahmi independent, Brahmi sign, ISO
VOWELS: list[tuple[str, str, str, int, int | None, str]] = [
    ("a", "அ", "", 0x11005, None, "a"),
    ("aa", "ஆ", "ா", 0x11006, 0x11038, "ā"),
    ("i", "இ", "ி", 0x11007, 0x1103A, "i"),
    ("ii", "ஈ", "ீ", 0x11008, 0x1103B, "ī"),
    ("u", "உ", "ு", 0x11009, 0x1103C, "u"),
    ("uu", "ஊ", "ூ", 0x1100A, 0x1103D, "ū"),
    ("e", "எ", "ெ", 0x1100F, 0x11042, "e"),
    ("ai", "ஐ", "ை", 0x11010, 0x11043, "ai"),
    ("o", "ஒ", "ொ", 0x11011, 0x11044, "o"),
]

BRAHMI_VIRAMA = 0x11046  # Brahmi virama, rendered as the Tamil-Brahmi pulli dot
OLD_TAMIL_VIRAMA = 0x11070
TAMIL_PULLI = "்"

FORMS = [v[0] for v in VOWELS] + ["_"]  # 10 forms per consonant


@dataclass(frozen=True)
class Glyph:
    label: str
    brahmi: str
    tamil: str
    iso: str
    kind: str  # "vowel" | "consonant"
    consonant: str | None
    vowel: str | None  # None for pulli

    def to_dict(self) -> dict:
        return asdict(self)


def _build() -> list[Glyph]:
    glyphs: list[Glyph] = []
    for key, ta, _b, _bs, iso in [(v[0], v[1], v[3], v[4], v[5]) for v in VOWELS]:
        glyphs.append(Glyph(f"V:{key}", chr(_b), ta, iso, "vowel", None, key))
    for ckey, cta, cb, ciso in CONSONANTS:
        for vkey, _vta, vsign_ta, _vb, vsign_b, viso in VOWELS:
            brahmi = chr(cb) + (chr(vsign_b) if vsign_b else "")
            glyphs.append(Glyph(f"{ckey}:{vkey}", brahmi, cta + vsign_ta, ciso + viso,
                                "consonant", ckey, vkey))
        glyphs.append(Glyph(f"{ckey}:_", chr(cb) + chr(BRAHMI_VIRAMA), cta + TAMIL_PULLI,
                            ciso, "consonant", ckey, None))
    return glyphs


GLYPHS: list[Glyph] = _build()
LABELS: list[str] = [g.label for g in GLYPHS]
BY_LABEL: dict[str, Glyph] = {g.label: g for g in GLYPHS}
# The classifier has one extra output, "noise": marks that are not letters (pits, cracks, stains, stone
# texture). Readers hide anything the model calls noise.
NOISE_LABEL = "noise"
MODEL_LABELS: list[str] = LABELS + [NOISE_LABEL]

# Reverse maps for text conversion
_B2CONS = {chr(cb): (cta, ciso) for _k, cta, cb, ciso in CONSONANTS}
_B2VOW = {chr(v[3]): (v[1], v[5]) for v in VOWELS}
_B2SIGN = {chr(v[4]): (v[2], v[5]) for v in VOWELS if v[4]}
_T2CONS = {cta: chr(cb) for _k, cta, cb, _i in CONSONANTS}
_T2VOW = {v[1]: chr(v[3]) for v in VOWELS}
_T2SIGN = {v[2]: chr(v[4]) for v in VOWELS if v[4]}
_VIRAMAS = {chr(BRAHMI_VIRAMA), chr(OLD_TAMIL_VIRAMA)}


def num_classes() -> int:
    return len(GLYPHS)


def brahmi_to_tamil(text: str) -> str:
    """Convert Tamil-Brahmi Unicode text to modern Tamil script."""
    out: list[str] = []
    i = 0
    while i < len(text):
        ch = text[i]
        if ch in _B2CONS:
            out.append(_B2CONS[ch][0])
            nxt = text[i + 1] if i + 1 < len(text) else ""
            if nxt in _B2SIGN:
                out.append(_B2SIGN[nxt][0])
                i += 1
            elif nxt in _VIRAMAS:
                out.append(TAMIL_PULLI)
                i += 1
        elif ch in _B2VOW:
            out.append(_B2VOW[ch][0])
        elif ch in _VIRAMAS:
            out.append(TAMIL_PULLI)
        else:
            out.append(ch)
        i += 1
    return "".join(out)


def brahmi_to_iso(text: str) -> str:
    """Convert Tamil-Brahmi Unicode text to ISO 15919 romanization."""
    out: list[str] = []
    i = 0
    while i < len(text):
        ch = text[i]
        if ch in _B2CONS:
            base = _B2CONS[ch][1]
            nxt = text[i + 1] if i + 1 < len(text) else ""
            if nxt in _B2SIGN:
                out.append(base + _B2SIGN[nxt][1])
                i += 1
            elif nxt in _VIRAMAS:
                out.append(base)
                i += 1
            else:
                out.append(base + "a")
        elif ch in _B2VOW:
            out.append(_B2VOW[ch][1])
        else:
            out.append(ch)
        i += 1
    return "".join(out)


def tamil_to_brahmi(text: str) -> str:
    """Convert modern Tamil script to Tamil-Brahmi Unicode (letters outside the set pass through)."""
    out: list[str] = []
    i = 0
    while i < len(text):
        ch = text[i]
        if ch in _T2CONS:
            out.append(_T2CONS[ch])
            nxt = text[i + 1] if i + 1 < len(text) else ""
            if nxt in _T2SIGN:
                out.append(_T2SIGN[nxt])
                i += 1
            elif nxt == TAMIL_PULLI:
                out.append(chr(BRAHMI_VIRAMA))
                i += 1
            elif nxt in ("ே", "ோ"):  # long e/o: no separate sign in early Tamil-Brahmi
                out.append(_T2SIGN["ெ" if nxt == "ே" else "ொ"])
                i += 1
            elif nxt == "ௌ":
                out.append(chr(0x11045))
                i += 1
        elif ch in _T2VOW:
            out.append(_T2VOW[ch])
        elif ch == "ஏ":
            out.append(_T2VOW["எ"])
        elif ch == "ஓ":
            out.append(_T2VOW["ஒ"])
        else:
            out.append(ch)
        i += 1
    return "".join(out)


def labels_to_brahmi(labels: list[str]) -> str:
    return "".join(BY_LABEL[l].brahmi if l in BY_LABEL else "?" for l in labels)


CONSONANTS_PUBLIC: list[dict] = [
    {"key": k, "tamil": ta, "brahmi": chr(cp), "iso": iso, "codepoint": f"U+{cp:05X}"}
    for k, ta, cp, iso in CONSONANTS
]
VOWELS_PUBLIC: list[dict] = [
    {"key": v[0], "tamil": v[1], "brahmi": chr(v[3]), "iso": v[5], "codepoint": f"U+{v[3]:05X}"}
    for v in VOWELS
]


_SIGNS_OR_VIRAMA = set(_B2SIGN) | _VIRAMAS | {chr(0x11045)}


def split_aksharas(brahmi: str) -> list[str]:
    """Split Brahmi text into akshara units (base letter + optional vowel sign / virama).

    Spaces are kept as separate " " items so callers can see word boundaries.
    """
    units: list[str] = []
    for ch in brahmi:
        if ch in _SIGNS_OR_VIRAMA and units and units[-1] != " ":
            units[-1] += ch
        else:
            units.append(ch)
    return units
