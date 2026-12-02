# BrahmiLens — Research Notes

*BrahmiLens (கல்மொழி, "language of stone"). Research compiled 27–28 Nov 2026.*

## 1. Problem

Tamil Nadu holds thousands of stone inscriptions. The oldest group is in **Tamil-Brahmi
(Tamizhi)**, dated paleographically to roughly the 3rd century BCE – 1st century CE, with use
continuing to about the 6th century CE. Later inscriptions use **Vatteluttu** (about 6th–14th c.),
**Grantha** and early **Tamil** script. Very few people can read these scripts, and the stones are
eroded, stained, cracked and badly lit. A phone app that turns a photo into readable modern Tamil,
with honest confidence scores, does not exist for the public today.

## 2. Corpus facts that shape the design

- Iravatham Mahadevan's 1966 corpus collected 76 Tamil-Brahmi rock inscriptions from 21 sites. His
  2003 *Early Tamil Epigraphy* (Harvard Oriental Series 62) is the definitive edition and gives
  readings for nearly every word in the cave corpus.
- Most early inscriptions are **short dedicatory texts** in caves (who donated a rock bed, who cut it).
  So the vocabulary is small and repetitive. A small epigraphic glossary gives real value for the
  explanation step.
- Tamil-Brahmi differs from Ashokan Brahmi: extra letters for ḻ, ṟ, ṉ, ḷ and a visible dot
  (pulli/virama) instead of conjuncts.

## 3. Unicode and fonts

- Brahmi block U+11000–1107F. Old Tamil letters: U+11034 LLA (ள), U+11035 LLLA (ழ),
  U+11036 RRA (ற), U+11037 NNNA (ன).
- Unicode 14 added six Old Tamil characters (proposal L2/19-402, Vinodh Rajan & Shriramana Sharma):
  U+11070 Old Tamil virama, U+11071/72 short e/o, U+11073/74 short e/o vowel signs, U+11075 Old Tamil LA.
- **Noto Sans Brahmi** (SIL OFL 1.1) has glyphs for all of these. Verified locally: 115 Brahmi
  codepoints including U+11070–11075. It needs complex shaping (HarfBuzz/raqm) for vowel signs.
- **Aksharamukha** (Vinodh Rajan, Python package) converts Tamil ⇄ Tamil Brahmi ⇄ ISO 15919. We use
  our own deterministic table at runtime and Aksharamukha as a cross-check in tests.

## 4. Prior work (what exists, what is missing)

| Work | Script | Notes |
|---|---|---|
| TAMIZHI handwritten dataset (ACM TALLIP) | Tamil-Brahmi | ~190,000 isolated handwritten glyph samples, CNN classifier |
| Munivel & Enigo 2022 (DESIDOC JLIT) | Tamil-Brahmi (printed) | CNN-RNN-CTC + Tesseract, ~91% on printed text; on-site inscriptions left as future work |
| DR-LIFT, Heritage Science 2024 | 3rd-century Tamil inscriptions | Detect–recognise–label–interpret framework |
| Siamese CNN-RNN (JISIS) | Vatteluttu | 1,800 segmented images, 28 characters, 98% |
| Stroke-based augmentation (IEEE Access 2024) | Vatteluttu | 7–10% gain over geometric augmentation; beats GAN/NST |
| TrOCR on palm leaf (PACLIC 2025) | Vatteluttu palm leaf | Transformer OCR |
| Jayanthi & Uma Maheswari, Heritage Science 2024 | 11th c. Tamil (Thanjavur) | Compares 34 preprocessing methods on stone backgrounds |
| Giridhar et al., arXiv 1907.04917 | 7th–12th c. Tamil | Otsu + CNN + Tesseract, 77.7% combined |
| InscriptionOCR, arXiv 2610.09439 | **Ashokan** Brahmi | ~254k 64×64 glyphs, 564 classes; Brahmi→Devanagari→ISO; M2M-100 Prakrit→English (BLEU 56.4). CC BY-NC 4.0 |
| Tamil Virtual Academy "Inscription Reader" (launched Aug 2024) | 6th–10th c. Tamil | Government desktop software; not Tamil-Brahmi, not an open mobile app |
| IFP "Echoes" historical atlas | Tamil temple inscriptions | Map-based browsing of existing records, no recognition |

**Gap BrahmiLens fills:** an open, phone-first, end-to-end reader that targets Tamil-Brahmi first, shows
per-glyph confidence instead of a single "answer", lets people correct glyphs (which becomes training
data), and builds a geotagged public atlas.

## 5. Datasets to use

1. **Synthetic (built in this repo):** render each akshara class with Noto Sans Brahmi, then simulate
   carving: emboss under random light, stone texture, erosion, cracks, lichen blotches, perspective,
   elastic warp. This makes it possible to train with zero labelled photos.
2. **Tamil Brahmi Stone Inscription dataset (TBSI)** — Mendeley Data, DOI 10.17632/2spz2js9jp.1,
   CC BY 4.0, published 24 Aug 2026. Degraded photos from TN Archaeology archives; sources cover 93
   inscriptions across 30+ sites. Annotation format not stated on the landing page; use it first for
   enhancement and segmentation evaluation.
3. **TAMIZHI handwritten set** (~190k glyphs) — request from authors for glyph-level pre-training.
4. **Deteriorated Inscription Images** (figshare 25600944, funded by Tamil Virtual Academy) —
   enhancement benchmark.
5. **User corrections** — every corrected glyph crop is stored with its label (`/api/export/corrections`).

## 6. Image enhancement: what works on carved stone

- Grazing (raking) light and RTI/photometric stereo reveal shallow grooves best. Phone-friendly
  version: capture 3–4 photos with the torch from different sides, then compute a normal/relief map.
  MVP ships a single-image approximation: background flattening, CLAHE, multi-direction gradient
  relief ("virtual raking light"), non-local-means denoise, Sauvola thresholding.
- Median filter + Canny was reported to work well for Tamil-Brahmi inscription images (EasyChair 11546).
- Polarity varies: grooves can be darker (shadow) or lighter (chalk/whitewash). Detect it automatically.

## 7. Recognition design decisions

- **Akshara-level classes** (consonant + vowel form as one class), matching how prior Tamil-Brahmi work
  labels glyphs: 18 consonants × 10 forms (a, ā, i, ī, u, ū, e, ai, o, pulli) + 9 independent vowels
  = **189 classes**.
- Small CNN (≈ 0.5M params), 64×64 grayscale input, exported to **ONNX** so the same model runs on
  the server (onnxruntime) and later in the browser/phone (onnxruntime-web) for offline use.
- Top-k output with calibrated probabilities. Glyphs below threshold are shown as uncertain, never
  silently "corrected".
- Language-model rescoring with the epigraphic glossary to re-rank close alternatives (roadmap).

## 8. Explanation layer

- Rule-based first: glossary of frequent words in early Tamil cave inscriptions (pāḷi = rock-bed shelter,
  koṭupitōṉ = one who caused [it] to be given, ītta = gave, makaṉ = son, ūr = village, vaṇikaṉ =
  merchant, nikama = guild, etc.).
- Optional LLM (Ollama locally or any OpenAI-compatible endpoint) receives the transcription plus
  per-glyph confidence and must flag uncertain readings. The UI labels this output as interpretation,
  not a scholarly reading.

## 9. Risks

- Real-photo accuracy will be far below synthetic accuracy until fine-tuned on real crops.
- Segmentation of touching or broken glyphs is the hardest part; manual box editing is planned.
- Readings of historical texts can be contested; always show source glyphs, confidence, and a
  "verify with an epigraphist" note.

## Sources

- Unicode Brahmi chart (U11000.pdf) and proposal L2/19-402 — unicode.org
- Noto Sans Brahmi — notofonts / fontsource (OFL 1.1)
- Aksharamukha — pypi.org/project/aksharamukha
- Munivel & Enigo 2022, doi:10.14429/djlit.42.4.17742
- Krithiga et al., "Ancient Character Recognition: A Comprehensive Review", IEEE Access 2025
- DR-LIFT, Heritage Science (Dec 2024)
- Jayanthi & Uma Maheswari, Heritage Science 2024, doi:10.1186/s40494-024-01169-6
- Ayyoob & Ilyas, Stroke-based augmentation, IEEE Access 2024, doi:10.1109/ACCESS.2024.3505238
- InscriptionOCR, arXiv:2610.09439
- Giridhar et al., arXiv:1907.04917
- TBSI dataset, Mendeley Data doi:10.17632/2spz2js9jp.1
- Tamil Nadu Govt press release 1299 (27 Aug 2024), Tamil Virtual Academy software launch
- Mahadevan, *Early Tamil Epigraphy* (2003); II International Conference-Seminar of Tamil Studies (1968)
- Einarsson, Hawkins, Debevec, "Photometric Stereo for Archeological Inscriptions" (SIGGRAPH 2004)

## v1.0 additions (28 Nov 2026)

**Famous finds (Explore tab).** Summaries were checked against: Google Arts & Culture's Mangulam story
(Kaṭalaṉ Vaḻuti, servant of Neṭuñcaḻiyaṉ; earliest ழ); the Tamil Nadu State Department of Archaeology's
Keeladi page (56 Tamil-Brahmi sherds) and The Federal's critique of how the 580 BCE dates were applied
to the script; *Jaina Inscriptions in Tamilnadu* (Pugalur Nos. 1–2: Ceṅkāyapaṉ of Yāṟṟūr; Iḷaṅkaṭuṅkō,
Peruṅkaṭuṅkōṉ, Kō Ātaṉ Cel Irumpoṟai) and *Jainthology* (Alagarmalai donors: gold, salt, sugar, iron and
cloth merchants); Wikipedia's Tamil inscriptions / Tamil-Brahmi pages (Jambai and the Satiyaputo,
Quseir al-Qadim “pāṉai oṟi”, Keeladi names Ātaṉ, Kuviraṉ, Ticaṉ); the Khuan Luk Pat touchstone
(“perumpataṉ kal”). Dates follow Mahadevan where available; contested early dates (Keeladi, Porunthal)
are labelled as debated in the app.

**Native builds.** Capacitor 8: iOS via Swift Package Manager by default, Xcode 26+, iOS 15 deployment
target; Android SDK 36 / min 24, JDK 21, AGP 8.13, Gradle 8.14. GitHub's `macos-26` runner (GA Feb 2026)
ships Xcode 26. An unsigned IPA is an `xcodebuild archive` with `CODE_SIGNING_ALLOWED=NO`, then
`Payload/App.app` zipped. Capacitor 8.3+ injects `--safe-area-inset-*` CSS variables on Android because
WebView < 140 reports `env(safe-area-inset-*)` wrongly under edge-to-edge (Android 15+). Sideloadly on
Windows needs iTunes and iCloud from apple.com; free Apple IDs re-sign every 7 days, 3 apps at a time,
and iOS 16+ needs Developer Mode.

**Workflow actions (Nov 2026).** actions/checkout v6, setup-node v6, setup-java v5, setup-python v6,
upload-artifact v6, download-artifact v7, upload-pages-artifact v4, deploy-pages v4,
softprops/action-gh-release v3 — all on the Node 24 runtime. Linted with actionlint 1.7.12.

## v1.1 — training on real letters (1 Dec 2026)

**Why.** Until v1.0 the classifier had only ever seen one font (Noto Sans Brahmi) carved by the synthetic
generator. Scored on real letters it had never seen, it got about a third of them right (35.6 % mean over five
real test sets), and on thin pen strokes it mostly answered "ra".

**What real data exists.** Searched GitHub, Hugging Face, Kaggle, Zenodo and Mendeley. Kaggle, Zenodo and
Mendeley cannot be reached from the build machine, so the Tamil Brahmi Stone Inscription dataset (Mendeley) and
the Sri Lankan BrahmiGAN release (Zenodo) were used through their GitHub copies where one exists. The
InscriptionOCR dataset (IIT Gandhinagar, 2026) is font-rendered like ours, so it adds no real shapes. Two
"Tamil inscription" repositories turned out to contain medieval (Chola-period) Tamil letters, not Tamil-Brahmi,
and were not used.

| Source (GitHub) | What it is | Used for |
|---|---|---|
| RuthvikAnupati/Handwritten-Brahmi-Script-Recognition- | ~6.5k scans of handwritten Brahmi, consistent IAST class names | train / val / test (split by original letter) |
| PranavRajnish/Capstone_Brahmi_Inscriptions | Ashokan Brahmi letters written by 35 people | train (writers 1–27), val (28–30), test (31–35, never seen) |
| Upadhya12/BrahmiOCR_Fresh — BrahmiGAN | letters generated by a GAN trained on 888 real Sri Lankan Early Brahmi inscription crops | train / val / test (capped at 420 per letter) |
| Upadhya12/BrahmiOCR_Fresh — Dataset/ | real photo crops of Sri Lankan inscriptions | **test only** |
| Yash-Kashyap/…-Using-OCR | phone photos of letters written on paper | **test only** |
| sandhu-sandeep/brahmi-segmentation-data | real Ashokan pillar patches with hand-drawn stroke masks | polarity study, real-stone "noise" tiles |

Every source names its classes differently ("cha" for ca, "ta" for retroflex ṭa in one set and dental ta in
another…), so each mapping to BrahmiLens labels was checked by eye against the Noto glyphs and then against
the old model's predictions (`real_data.py verify`). Ambiguous classes were dropped (a later form of ña, an
uncertain o). 115 of the 189 letter classes have real examples; the Tamil-only letters ḻ ḷ ṟ ṉ and ṅ still come
from the generator only. The images stay in their repositories — `real_data.py fetch` downloads them at pinned
commits; none are redistributed. Check each repository's terms before commercial use.

**How the model learns from them.**
1. Real letters as they are (normalised to 48×48 tiles exactly like the reader does).
2. Real letter *shapes* carved into stone: each training letter's stroke mask goes through the same carving
   simulator as the font glyphs (`gen_dataset.py --from-real`), so the model sees real hand variation on
   realistic stone.
3. Font glyphs for all 189 classes, as before.
4. A new 190th class, **noise**: boxes the segmenter finds that are not letters — from synthetic panels (any box
   touching no letter) and from real pillar patches away from every stroke. The reader hides anything the
   model calls noise, instead of forcing every pit or crack into a letter.

Training adds rotation (±10°), shear, stroke thickening/thinning, blur, noise and gamma changes. The network is
wider (32-64-128-256, 0.63M parameters, about 1.9× the work per letter). After training, one temperature is fitted
on held-out letters and folded into the last layer, so displayed confidences are calibrated.

**Polarity.** On the real pillar patches the old automatic polarity choice was right only 57 % of the time,
although strokes were darker than the surface in 84 % of them. Light strokes now have to win by a clear margin
(0.5 on the response-shape score): 75 % right on the real patches, and slightly better on synthetic panels too.

**Reading both ways.** The polarity score is still a weak signal: on the app's own "Village seat" sample
(light letters) light won by only 0.07, inside the margin, and the reading came out as noise. With a
"noise" class the classifier itself can say which reading is made of letters, so *thorough* mode now
segments the photo both ways, classifies both (the second on at most 24 evenly spaced boxes) and keeps the
other reading when its mean (best letter − noise) is higher by 0.3 or more. On 120 synthetic panels with
known stroke masks this picked the right polarity 90 % of the time against 77.5 % for the score alone; on
the real pillar patches, where neither reading gives clean letters, it rarely overrides the score (7 % of
patches) and stays at 71–73 %.

**Results** (held-out real letters: `training/eval_real.py`, written to `backend/models/real_eval.json`;
end-to-end: `training/evaluate.py --panels 40`, written to `backend/models/eval.json`).

| Real test set (top-1) | v1.0 | v1.1 fast | v1.1 thorough |
|---|---|---|---|
| Handwritten scans (460) | 55.4 % | 95.2 % | 94.6 % |
| Ashokan, unseen writers (409) | 24.0 % | 99.0 % | 99.5 % |
| Sri Lankan Early Brahmi, GAN (882) | 59.6 % | 100 % | 100 % |
| Real inscription photo crops (454) | 25.1 % | 50.0 % | 51.1 % |
| Phone photos of written letters (115) | 13.9 % | 87.8 % | 87.8 % |
| Mean | 35.6 % | 86.4 % | 86.6 % |

- Top-5 on the real inscription photo crops: 69.2 %. Font glyphs (7,560 held-out synthetic carvings): 94.6 %
  top-1, 99.2 % top-5 (v1.0: 95.0 %, 99.3 %), so the real data cost almost nothing on clean font shapes.
- Calibration: temperature 0.656; expected calibration error 0.066 → 0.006 on held-out real letters.
- The noise class matters more than any single number above suggests. Trained on real letters without it,
  the wider network turned every pit and crack into a confident letter and the end-to-end letter error rate
  on synthetic panels rose above 100 % (insertions). With it: 36 % (light wear) and 30 % (heavy wear),
  against 46 % and 39 % for v1.0 under the same pipeline.
- Thorough mode, end-to-end: letter error 27 % and 22 %, median error per panel 7 % and 8 %, panels with at
  most 10 % error 60 % and 57.5 % (fast: 52.5 % both), letter count exactly right on 70 % and 62.5 % of panels
  (fast: 62.5 % and 55 %). Nearly all of the gain comes from reading both ways; re-reading unsure letters
  turned ±6° adds about 0.2 points on the real letter sets and is only done for letters below 90 % (which gives
  the same accuracy as re-reading every letter).
- App sample stones: text match 86 % fast → 97 % thorough ("Village seat" 37 % → 94 %).

**Speed.** The on-device network went from 0.36M to 0.63M parameters, so the convolution was rewritten:
16 sums (4 output channels × 4 pixels) are kept in local variables over a zero-padded input with repacked
weights, so the inner loop stores nothing. On the 2-core test machine one letter now takes 50–60 ms instead
of about 115 ms with the old loop, which is a little faster than the smaller v1.0 network ran before (68 ms).
With one classifier worker, a photo takes 1.7–3.8 s fast and 3.5–5.8 s thorough; phones and laptops with
more cores run up to four workers. The TypeScript network
matches the ONNX model to 3 × 10⁻⁵ in the logits (`npm run test:engine`).

**Still open.** Real inscription photos remain the hard case (half right first time). The Tamil-only letters
ḻ ḷ ṟ ṉ ṅ have no real examples. The next steps are labelled crops of real Tamil-Brahmi inscriptions (the
correction export collects exactly that), a detector instead of connected components, and a language model
over the top-five guesses.
