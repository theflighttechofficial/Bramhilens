"""SQLite storage for saved scans (the public atlas) and glyph corrections."""
from __future__ import annotations

import json
import os
import sqlite3
import time
import uuid
from contextlib import contextmanager
from pathlib import Path

DATA_DIR = Path(os.environ.get("KALMOZHI_DATA_DIR", Path(__file__).resolve().parents[1] / "data"))

SCHEMA = """
CREATE TABLE IF NOT EXISTS scans (
    id TEXT PRIMARY KEY,
    created REAL NOT NULL,
    title TEXT,
    place TEXT,
    lat REAL,
    lon REAL,
    notes TEXT,
    image_path TEXT NOT NULL,
    brahmi TEXT,
    tamil TEXT,
    iso TEXT,
    mean_confidence REAL,
    reading_json TEXT
);
CREATE TABLE IF NOT EXISTS corrections (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    scan_id TEXT NOT NULL REFERENCES scans(id) ON DELETE CASCADE,
    created REAL NOT NULL,
    line INTEGER NOT NULL,
    glyph INTEGER NOT NULL,
    predicted TEXT,
    corrected TEXT NOT NULL,
    bbox TEXT NOT NULL,
    crop_path TEXT
);
CREATE INDEX IF NOT EXISTS idx_scans_created ON scans(created DESC);
"""


class Store:
    def __init__(self, data_dir: Path = DATA_DIR):
        self.dir = Path(data_dir)
        (self.dir / "images").mkdir(parents=True, exist_ok=True)
        (self.dir / "crops").mkdir(parents=True, exist_ok=True)
        self.db = self.dir / "kalmozhi.sqlite3"
        with self._conn() as c:
            c.executescript(SCHEMA)

    @contextmanager
    def _conn(self):
        c = sqlite3.connect(self.db)
        c.row_factory = sqlite3.Row
        c.execute("PRAGMA foreign_keys = ON")
        try:
            yield c
            c.commit()
        finally:
            c.close()

    def save_scan(self, image: bytes, reading: dict, title: str | None, place: str | None,
                  lat: float | None, lon: float | None, notes: str | None) -> str:
        sid = uuid.uuid4().hex[:12]
        path = self.dir / "images" / f"{sid}.jpg"
        path.write_bytes(image)
        slim = {k: v for k, v in reading.items() if k != "images"}
        with self._conn() as c:
            c.execute(
                "INSERT INTO scans VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (sid, time.time(), title, place, lat, lon, notes, str(path.name),
                 reading["text"]["brahmi"], reading["text"]["tamil"], reading["text"]["iso"],
                 reading["stats"]["mean_confidence"], json.dumps(slim, ensure_ascii=False)),
            )
        return sid

    def list_scans(self, limit: int = 200) -> list[dict]:
        with self._conn() as c:
            rows = c.execute(
                "SELECT id, created, title, place, lat, lon, brahmi, tamil, iso, mean_confidence "
                "FROM scans ORDER BY created DESC LIMIT ?", (limit,)).fetchall()
        return [dict(r) for r in rows]

    def get_scan(self, sid: str) -> dict | None:
        with self._conn() as c:
            r = c.execute("SELECT * FROM scans WHERE id = ?", (sid,)).fetchone()
            if not r:
                return None
            d = dict(r)
            d["reading"] = json.loads(d.pop("reading_json") or "{}")
            d["corrections"] = [dict(x) for x in c.execute(
                "SELECT line, glyph, predicted, corrected, created FROM corrections WHERE scan_id = ? "
                "ORDER BY id", (sid,)).fetchall()]
        return d

    def image_path(self, sid: str) -> Path | None:
        with self._conn() as c:
            r = c.execute("SELECT image_path FROM scans WHERE id = ?", (sid,)).fetchone()
        return self.dir / "images" / r["image_path"] if r else None

    def add_correction(self, sid: str, line: int, glyph: int, predicted: str | None, corrected: str,
                       bbox: list[int], crop_png: bytes | None) -> int:
        crop_path = None
        if crop_png:
            crop_name = f"{sid}_{line}_{glyph}_{int(time.time() * 1000)}.png"
            (self.dir / "crops" / crop_name).write_bytes(crop_png)
            crop_path = crop_name
        with self._conn() as c:
            cur = c.execute(
                "INSERT INTO corrections (scan_id, created, line, glyph, predicted, corrected, bbox, crop_path) "
                "VALUES (?,?,?,?,?,?,?,?)",
                (sid, time.time(), line, glyph, predicted, corrected, json.dumps(bbox), crop_path))
            return int(cur.lastrowid)

    def export_corrections(self) -> list[dict]:
        with self._conn() as c:
            rows = c.execute("SELECT scan_id, corrected, predicted, bbox, crop_path FROM corrections "
                             "WHERE crop_path IS NOT NULL ORDER BY id").fetchall()
        return [dict(r) for r in rows]

    def delete_scan(self, sid: str) -> bool:
        p = self.image_path(sid)
        with self._conn() as c:
            n = c.execute("DELETE FROM scans WHERE id = ?", (sid,)).rowcount
        if p and p.exists():
            p.unlink()
        return n > 0
