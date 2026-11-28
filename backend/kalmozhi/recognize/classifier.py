"""ONNX glyph classifier wrapper."""
from __future__ import annotations

import json
import os
from dataclasses import dataclass
from pathlib import Path

import numpy as np

from ..script import BY_LABEL, LABELS

MODEL_DIR = Path(os.environ.get("KALMOZHI_MODEL_DIR", Path(__file__).resolve().parents[2] / "models"))


@dataclass
class Prediction:
    label: str
    confidence: float
    alternatives: list[tuple[str, float]]


class GlyphClassifier:
    def __init__(self, model_dir: Path = MODEL_DIR):
        self.model_dir = Path(model_dir)
        self.session = None
        self.labels = LABELS
        onnx_path = self.model_dir / "glyphnet.onnx"
        if onnx_path.exists():
            import onnxruntime as ort

            opts = ort.SessionOptions()
            opts.intra_op_num_threads = max(1, (os.cpu_count() or 2) // 2)
            self.session = ort.InferenceSession(str(onnx_path), opts, providers=["CPUExecutionProvider"])
            labels_path = self.model_dir / "labels.json"
            if labels_path.exists():
                self.labels = json.loads(labels_path.read_text(encoding="utf-8"))
            if self.labels != LABELS:
                missing = [l for l in self.labels if l not in BY_LABEL]
                if missing:
                    raise RuntimeError(f"Model labels not in glyph inventory: {missing[:5]}")

    @property
    def ready(self) -> bool:
        return self.session is not None

    def predict(self, tiles: np.ndarray, top_k: int = 5, temperature: float = 1.0) -> list[Prediction]:
        """tiles: float32 array (N, 48, 48) in [0, 1]."""
        if len(tiles) == 0:
            return []
        if not self.ready:
            return [Prediction("?", 0.0, []) for _ in range(len(tiles))]
        x = tiles.astype(np.float32)[:, None, :, :]
        logits = self.session.run(None, {"tile": x})[0] / temperature
        logits -= logits.max(axis=1, keepdims=True)
        probs = np.exp(logits)
        probs /= probs.sum(axis=1, keepdims=True)
        out: list[Prediction] = []
        for p in probs:
            idx = np.argsort(-p)[:top_k]
            alts = [(self.labels[i], float(p[i])) for i in idx]
            out.append(Prediction(alts[0][0], alts[0][1], alts[1:]))
        return out
