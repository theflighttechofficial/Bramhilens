# Roadmap

## Done in v1.1 — real letters
- [x] Train on real Brahmi letters from five public datasets; held-out real test sets (mean top-1 35.6 % → 86.4 %).
- [x] Real letter shapes carved through the stone simulator; stroke thickening/thinning augmentation.
- [x] "Noise" class for marks that are not letters.
- [x] Temperature calibration so "80% confident" is right about 80% of the time (ECE 0.006).
- [x] Thorough reading: both polarities judged by the classifier, unsure letters re-read turned ±6°.

## Next — real-stone accuracy
- [ ] Download the TBSI dataset (Mendeley, CC BY 4.0; not reachable from the build machine). Hand-label
      1–2k glyph boxes of real Tamil-Brahmi with a small labelling page built on the correction flow.
- [ ] Real examples for the Tamil-only letters ḻ ḷ ṟ ṉ ṅ.
- [ ] Fine-tune with `training/finetune_real.py` on exported corrections; per-class accuracy on real stone.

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
