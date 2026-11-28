"""Explanation layer: glossary-based summary plus optional LLM interpretation.

LLM is optional. Set an OpenAI-compatible endpoint, for example Ollama:
    KALMOZHI_LLM_URL=http://localhost:11434/v1
    KALMOZHI_LLM_MODEL=qwen3:4b
    KALMOZHI_LLM_KEY=            (optional bearer token)
"""
from __future__ import annotations

import os

import httpx

from .glossary import find_terms

_CATEGORY_HINT = {
    "donation": "a donation record",
    "place": "a reference to a place or rock shelter",
    "kinship": "family relationships of the people named",
    "title": "titles of monks, teachers or devotees",
    "occupation": "occupations such as merchants or guilds",
    "polity": "rulers or ruling families",
    "verb": "who made or carved the shelter",
}

SYSTEM_PROMPT = (
    "You help ordinary visitors understand early Tamil stone inscriptions. You receive a machine "
    "transcription of a Tamil-Brahmi inscription, per-glyph confidence, and glossary matches. "
    "Rules: (1) Never present a guess as fact. (2) Glyphs marked [?] are uncertain; say how the "
    "reading changes if they are wrong. (3) Most early Tamil-Brahmi cave inscriptions record a gift "
    "of a rock bed (paḷi) to ascetics, naming donor, family, village or ruler — use that as context, "
    "not as certainty. (4) Answer in short plain English, then one line in modern Tamil. "
    "(5) End with: 'Verify with an epigraphist before citing.'"
)


def rule_based(tamil: str, mean_conf: float) -> dict:
    terms = find_terms(tamil)
    cats = []
    for t in terms:
        if t["category"] not in cats:
            cats.append(t["category"])
    if terms:
        summary = "Possible content: " + "; ".join(_CATEGORY_HINT[c] for c in cats) + "."
    else:
        summary = ("No common early-inscription words found. The text may be a personal name, a "
                   "short label, or the reading may contain errors.")
    if mean_conf < 0.5:
        summary += " Overall recognition confidence is low — treat this reading as a rough draft."
    return {"summary": summary, "terms": terms}


def llm_available() -> bool:
    return bool(os.environ.get("KALMOZHI_LLM_URL"))


def llm_explain(brahmi: str, tamil: str, iso: str, marked: str, terms: list[dict],
                timeout: float = 60.0) -> str | None:
    base = os.environ.get("KALMOZHI_LLM_URL")
    if not base:
        return None
    model = os.environ.get("KALMOZHI_LLM_MODEL", "qwen3:4b")
    key = os.environ.get("KALMOZHI_LLM_KEY", "")
    glossary = "\n".join(f"- {t['iso']}: {t['meaning']}" for t in terms) or "- none"
    user = (f"Tamil-Brahmi: {brahmi}\nModern Tamil: {tamil}\nISO 15919: {iso}\n"
            f"Uncertain glyphs marked: {marked}\nGlossary matches:\n{glossary}\n\n"
            "Explain what this inscription probably says and why.")
    headers = {"Authorization": f"Bearer {key}"} if key else {}
    try:
        r = httpx.post(f"{base.rstrip('/')}/chat/completions", headers=headers, timeout=timeout, json={
            "model": model, "temperature": 0.2,
            "messages": [{"role": "system", "content": SYSTEM_PROMPT}, {"role": "user", "content": user}],
        })
        r.raise_for_status()
        return r.json()["choices"][0]["message"]["content"].strip()
    except Exception as exc:  # noqa: BLE001 — explanation is optional; never fail the read
        return f"(LLM explanation unavailable: {type(exc).__name__})"
