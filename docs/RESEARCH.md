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
