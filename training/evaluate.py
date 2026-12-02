"""End-to-end evaluation on synthetic inscription panels.

Measures akshara error rate (AER, Levenshtein over akshara units) of the full pipeline:
enhance -> segment -> classify. Ground truth comes from the rendered text.

Usage:
    python training/evaluate.py --panels 60 --severity 0.3 0.6 [--modes fast thorough]
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import cv2
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
from kalmozhi.pipeline import ReadOptions, read_image  # noqa: E402
from kalmozhi.recognize.classifier import GlyphClassifier  # noqa: E402
from kalmozhi.script import GLYPHS, split_aksharas, tamil_to_brahmi  # noqa: E402
from kalmozhi.synth import synth_inscription  # noqa: E402

PHRASES = ["கணிய் நந்தி", "பளிய் கொடுபிதொன்", "வணிகன் மகன்", "ஈத்த பளி", "ஊர் அதிட்டானம்",
           "செய்த", "இளங்கொ மகன்", "அமணன் உபாசன்", "தந்தை மகள்", "பாணடியன் கொ"]


def lev(a: list[str], b: list[str]) -> int:
    d = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        prev, d[0] = d[0], i
        for j, y in enumerate(b, 1):
            prev, d[j] = d[j], min(d[j] + 1, d[j - 1] + 1, prev + (x != y))
    return d[-1]


def units(text: str) -> list[str]:
    return [u for u in split_aksharas(text.replace("\n", " ")) if u != " "]


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--panels", type=int, default=40)
    ap.add_argument("--severity", type=float, nargs="+", default=[0.3, 0.6])
    ap.add_argument("--random-glyphs", action="store_true", help="random akshara strings instead of phrases")
    ap.add_argument("--modes", nargs="+", default=["fast", "thorough"], choices=["fast", "thorough"])
    a = ap.parse_args()
    clf = GlyphClassifier()
    if not clf.ready:
        sys.exit("Model not found in backend/models. Run training/train.py first.")
    report = {mode: evaluate(clf, a, mode == "thorough") for mode in a.modes}
    out = Path(__file__).resolve().parents[1] / "backend" / "models" / "eval.json"
    out.write_text(json.dumps(report, indent=2))


def evaluate(clf: GlyphClassifier, a: argparse.Namespace, thorough: bool) -> dict:
    report = {}
    for sev in a.severity:
        errs = tot = seg_ok = 0
        per_panel: list[float] = []
        for i in range(a.panels):
            rng = np.random.default_rng(1000 + i)
            if a.random_glyphs:
                lines = ["".join(GLYPHS[k].brahmi for k in rng.integers(0, len(GLYPHS), 5)) for _ in range(2)]
            else:
                lines = [tamil_to_brahmi(PHRASES[k]) for k in rng.choice(len(PHRASES), 2, replace=False)]
            img = synth_inscription(lines, rng, severity=sev)
            data = cv2.imencode(".jpg", img, [cv2.IMWRITE_JPEG_QUALITY, 90])[1].tobytes()
            r = read_image(data, clf, ReadOptions(return_images=False, thorough=thorough))
            gt, pr = units(" ".join(lines)), units(r["text"]["brahmi"])
            e = lev(gt, pr)
            errs += e
            tot += len(gt)
            per_panel.append(e / max(1, len(gt)))
            seg_ok += int(r["stats"]["glyphs"] == len(gt))
        report[str(sev)] = {"akshara_error_rate": round(errs / tot, 4),
                            "median_panel_error": round(float(np.median(per_panel)), 4),
                            "panels_le_10pct_error": round(float(np.mean([x <= 0.1 for x in per_panel])), 3),
                            "segmentation_exact": round(seg_ok / a.panels, 3), "panels": a.panels}
        print("thorough" if thorough else "fast", sev, report[str(sev)], flush=True)
    return report


if __name__ == "__main__":
    main()
