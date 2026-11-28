# Roadmap

## v0.2 — real-stone accuracy
- [ ] Download the TBSI dataset (Mendeley, CC BY 4.0). Hand-label 1–2k glyph boxes with a small
      labelling page built on the existing correction flow.
- [ ] Fine-tune with `training/finetune_real.py`; report per-class accuracy on a held-out real set.
- [ ] Stroke-based augmentation (Ayyoob & Ilyas 2024 reported +7–10% on Vatteluttu).
- [ ] Temperature calibration so "80% confident" is right about 80% of the time.

## v0.3 — better segmentation
- [ ] Train a small detector (YOLO-nano / DBNet) on synthetic panels from `synth_inscription`
      plus labelled TBSI panels. Replace the connected-component heuristics.
- [ ] Manual box editing in the app (drag, split, merge).

## v0.4 — multi-light capture
- [ ] "Torch sweep" mode: 3–4 photos with the phone torch from different sides, photometric stereo
      normal map, relief rendering. Best known way to read shallow grooves.

## Done in v0.2
- [x] Whole reader runs on-device (TypeScript engine + Web Worker pool, parity-tested against Python).
- [x] Installable offline app (PWA) + website from one build; Capacitor Android project.
- [x] On-device library with map, GeoJSON export and correction export.
- [x] AI translation with the user's own key (Claude, OpenAI, Gemini, OpenRouter, local models).

## v0.5 — sync
- [ ] Optional sync of the library to the FastAPI server (shared atlas for a team).

## v0.6 — language model rescoring
- [ ] Beam search over top-k glyphs scored by a character n-gram model trained on published
      Tamil-Brahmi readings (Mahadevan 2003 corpus) and the glossary.

## Later
- [ ] Vatteluttu and Grantha script packs (same pipeline, new class sets).
- [ ] Epigraphist review mode: accept/reject readings, add references, export TEI/EpiDoc XML.
- [ ] Research paper: synthetic-to-real transfer for Tamil-Brahmi inscription OCR.
