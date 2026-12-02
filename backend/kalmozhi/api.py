"""Kalmozhi HTTP API (FastAPI).

Run:  uvicorn kalmozhi.api:app --reload --port 8000   (from backend/)
"""
from __future__ import annotations

import io
import os
import zipfile
from pathlib import Path
from typing import Annotated

import cv2
import numpy as np
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from . import __version__
from .pipeline import ReadOptions, crop_glyph_png, read_image
from .recognize.classifier import GlyphClassifier
from .script import BY_LABEL, CONSONANTS_PUBLIC, VOWELS_PUBLIC, GLYPHS, brahmi_to_iso, brahmi_to_tamil, tamil_to_brahmi
from .store import Store
from .synth import synth_inscription
from .text.explain import llm_available, llm_explain, rule_based

MAX_UPLOAD = 15 * 1024 * 1024

app = FastAPI(title="Kalmozhi API", version=__version__,
              description="Read Tamil-Brahmi stone inscriptions from photos.")
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.environ.get("KALMOZHI_CORS", "*").split(","),
    allow_methods=["*"], allow_headers=["*"],
)

clf = GlyphClassifier()
store = Store()


async def _read_upload(f: UploadFile) -> bytes:
    data = await f.read()
    if not data:
        raise HTTPException(400, "Empty file.")
    if len(data) > MAX_UPLOAD:
        raise HTTPException(413, "Image larger than 15 MB.")
    return data


@app.get("/api/health")
def health() -> dict:
    return {"ok": True, "version": __version__, "model_ready": clf.ready, "llm": llm_available(),
            "classes": len(GLYPHS)}


@app.get("/api/glyphs")
def glyphs() -> dict:
    return {"glyphs": [g.to_dict() for g in GLYPHS], "consonants": CONSONANTS_PUBLIC, "vowels": VOWELS_PUBLIC}


class TranslitIn(BaseModel):
    text: str = Field(max_length=5000)
    source: str = Field(pattern="^(tamil|brahmi)$")


@app.post("/api/transliterate")
def transliterate(body: TranslitIn) -> dict:
    brahmi = tamil_to_brahmi(body.text) if body.source == "tamil" else body.text
    return {"brahmi": brahmi, "tamil": brahmi_to_tamil(brahmi), "iso": brahmi_to_iso(brahmi)}


class ExplainIn(BaseModel):
    brahmi: str = Field(max_length=5000)
    marked: str | None = Field(default=None, max_length=8000)
    mean_confidence: float = Field(default=1.0, ge=0, le=1)
    use_llm: bool = False


@app.post("/api/explain")
def explain(body: ExplainIn) -> dict:
    """Re-explain a (possibly user-corrected) reading without re-running vision."""
    tamil, iso = brahmi_to_tamil(body.brahmi), brahmi_to_iso(body.brahmi)
    out = rule_based(tamil, body.mean_confidence)
    if body.use_llm:
        out["llm"] = llm_explain(body.brahmi, tamil, iso, body.marked or tamil, out["terms"])
    return {"tamil": tamil, "iso": iso, "explanation": out}


@app.post("/api/read")
async def read(
    image: Annotated[UploadFile, File()],
    polarity: Annotated[str, Form()] = "auto",
    explain: Annotated[bool, Form()] = False,
    mode: Annotated[str, Form()] = "thorough",
) -> dict:
    data = await _read_upload(image)
    dark = {"auto": None, "dark": True, "light": False}.get(polarity)
    try:
        return read_image(data, clf, ReadOptions(dark_strokes=dark, explain_with_llm=explain, thorough=mode != "fast"))
    except ValueError as e:
        raise HTTPException(400, str(e)) from e


@app.post("/api/scans")
async def save_scan(
    image: Annotated[UploadFile, File()],
    title: Annotated[str | None, Form()] = None,
    place: Annotated[str | None, Form()] = None,
    lat: Annotated[float | None, Form()] = None,
    lon: Annotated[float | None, Form()] = None,
    notes: Annotated[str | None, Form()] = None,
    polarity: Annotated[str, Form()] = "auto",
    mode: Annotated[str, Form()] = "thorough",
) -> dict:
    data = await _read_upload(image)
    if lat is not None and not -90 <= lat <= 90 or lon is not None and not -180 <= lon <= 180:
        raise HTTPException(400, "Invalid coordinates.")
    dark = {"auto": None, "dark": True, "light": False}.get(polarity)
    reading = read_image(data, clf, ReadOptions(dark_strokes=dark, return_images=False, thorough=mode != "fast"))
    sid = store.save_scan(data, reading, title, place, lat, lon, notes)
    return {"id": sid, "reading": reading}


@app.get("/api/scans")
def list_scans(limit: int = 200) -> dict:
    return {"scans": store.list_scans(min(max(limit, 1), 1000))}


@app.get("/api/scans/{sid}")
def get_scan(sid: str) -> dict:
    s = store.get_scan(sid)
    if not s:
        raise HTTPException(404, "Scan not found.")
    return s


@app.get("/api/scans/{sid}/image")
def scan_image(sid: str) -> FileResponse:
    p = store.image_path(sid)
    if not p or not p.exists():
        raise HTTPException(404, "Image not found.")
    return FileResponse(p, media_type="image/jpeg")


@app.delete("/api/scans/{sid}")
def delete_scan(sid: str) -> dict:
    if not store.delete_scan(sid):
        raise HTTPException(404, "Scan not found.")
    return {"deleted": sid}


class CorrectionIn(BaseModel):
    line: int = Field(ge=0)
    glyph: int = Field(ge=0)
    corrected: str


@app.post("/api/scans/{sid}/corrections")
def add_correction(sid: str, body: CorrectionIn) -> dict:
    s = store.get_scan(sid)
    if not s:
        raise HTTPException(404, "Scan not found.")
    if body.corrected not in BY_LABEL:
        raise HTTPException(400, f"Unknown glyph label: {body.corrected}")
    try:
        g = s["reading"]["lines"][body.line]["glyphs"][body.glyph]
    except (IndexError, KeyError) as e:
        raise HTTPException(400, "Glyph index out of range.") from e
    p = store.image_path(sid)
    crop = crop_glyph_png(p.read_bytes(), g["bbox"]) if p else None
    cid = store.add_correction(sid, body.line, body.glyph, g.get("label"), body.corrected, g["bbox"], crop)
    return {"id": cid, "predicted": g.get("label"), "corrected": body.corrected,
            "glyph": BY_LABEL[body.corrected].to_dict()}


@app.get("/api/export/corrections")
def export_corrections() -> StreamingResponse:
    """Zip of corrected glyph crops + labels.csv, ready for fine-tuning."""
    rows = store.export_corrections()
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        lines = ["file,label,predicted,scan_id"]
        for r in rows:
            src = store.dir / "crops" / r["crop_path"]
            if src.exists():
                z.write(src, f"crops/{r['crop_path']}")
                lines.append(f"crops/{r['crop_path']},{r['corrected']},{r['predicted']},{r['scan_id']}")
        z.writestr("labels.csv", "\n".join(lines) + "\n")
    buf.seek(0)
    return StreamingResponse(buf, media_type="application/zip",
                             headers={"Content-Disposition": "attachment; filename=kalmozhi-corrections.zip"})


DEMO_TEXTS = [
    "கணிய் நந்தி|பளிய் கொடுபிதொன்",
    "வணிகன் மகன்|ஈத்த பளி",
    "ஊர் அதிட்டானம்|செய்த",
    "இளங்கொ மகன்|கொடுபித பளி",
    "அமணன் உபாசன்|ஈத்த",
]


@app.get("/api/demo/sample.jpg")
def demo_sample(text: str | None = None, seed: int = 3, severity: float = 0.35) -> Response:
    """Synthetic carved inscription for trying the app without a real photo. Lines split by '|'."""
    text = text or DEMO_TEXTS[seed % len(DEMO_TEXTS)]
    words = [w for w in text.split("|") if w.strip()][:6] or ["கணிய் நந்தி"]
    rng = np.random.default_rng(seed)
    img = synth_inscription([tamil_to_brahmi(w) for w in words], rng, severity=min(max(severity, 0), 1))
    ok, buf = cv2.imencode(".jpg", img, [cv2.IMWRITE_JPEG_QUALITY, 92])
    return Response(buf.tobytes(), media_type="image/jpeg")


# Serve the built web app (app/dist) when present, for single-container deploys.
_DIST = Path(os.environ.get("KALMOZHI_WEB_DIST", Path(__file__).resolve().parents[2] / "app" / "dist"))
if _DIST.exists():
    app.mount("/", StaticFiles(directory=_DIST, html=True), name="web")
