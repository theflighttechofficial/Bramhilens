# Architecture

BrahmiLens (formerly Kalmozhi) is offline-first: the full reading pipeline runs in the browser / WebView. Python is the
reference implementation and the training environment; an optional FastAPI server exposes the same
pipeline over HTTP.

```
photo ─▶ decode + resize (≤1600 px, EXIF-aware)                     main thread
      ─▶ vision worker: gray → flatten → guided filter → CLAHE        Web Worker
                         → polarity → top-hat + Otsu → components
                         → merge marks / split touching → lines → 48×48 tiles
      ─▶ classifier pool (up to 4 workers): GlyphNet → top-5          Web Workers
      ─▶ text: Brahmi ⇄ Tamil ⇄ ISO 15919, faint-mark filter          main thread
      ─▶ meaning: glossary (offline) · AI provider with user key (online)
```

## Vision (`app/src/engine/`, mirrors `backend/kalmozhi/vision/`)

1. **Grayscale** with OpenCV's fixed-point BGR→gray weights.
2. **Background flattening:** divide by a Gaussian blur (σ = 15 % of the long side) approximated by
   three box blurs, so cost is independent of σ. Reflect-101 borders, as OpenCV.
3. **Guided filter** (r = 6, ε = (0.15·255)²): edge-preserving denoise from box means only. On the
   synthetic benchmark it matched non-local-means for segmentation at a tiny fraction of the cost.
4. **CLAHE** (clip 2.5, 8×8 tiles), a line-for-line port of OpenCV's algorithm including its padding
   rule and bilinear LUT interpolation.
5. **Polarity:** black-hat vs top-hat response, the more peaked one wins (user can override).
6. **Strokes:** square-element top-hat (van Herk/Gil-Werman running min/max, O(1) per pixel), Otsu,
   3×3 open, 5×5 close.
7. **Segmentation:** 8-connected components, crack filter (large extent, low ink), merge of stacked
   parts, attachment of vowel signs and the pulli dot, clustering of orphan marks, splitting of
   touching letters at ink-profile minima, removal of isolated blobs, line grouping, word gaps.
8. **Tiles:** each crop is flattened again, polarity-normalised (strokes bright), percentile
   stretched and area-resampled into a 40 px box inside a 48×48 tile.

`app/tests/parity.test.ts` verifies that the TypeScript engine produces identical letter boxes and
classifier tiles (MAE < 1e-4) to Python on test panels.

## Recognition

GlyphNet: 3 VGG blocks (24-48-96 channels) + a 192-channel conv + global average pooling + linear,
364k parameters. BatchNorm is folded into the convolutions at export (`training/export_web.py`) and
the forward pass is plain TypeScript (`glyphnet.ts`, max |Δ| vs PyTorch ≈ 1e-7). About 40 ms per
letter on a laptop core; tiles are split across a worker pool.

Classes: 18 consonants × 10 forms (a, ā, i, ī, u, ū, e, ai, o, pulli) + 9 independent vowels = 189.

Training data is synthetic: Noto Sans Brahmi glyphs rendered with HarfBuzz, then carved — stroke
width changes, erosion blobs, elastic warp, height map with stone texture, Lambertian shading under a
random light, groove fill (dark / chalk / none), stains, cracks, blur, noise, gamma, perspective and
crop jitter. 60 % of tiles also pass through the same enhancement as real photos.

## Text and meaning

- `lib/brahmi.ts` / `script/tamil_brahmi.py`: deterministic tables for Brahmi U+11000–1107F
  including Old Tamil letters; cross-checked against Aksharamukha in the Python tests.
- Letters below 0.45 confidence are "unsure"; below 0.30 they are treated as faint marks and left out
  of the text unless the user keeps them.
- `engine/glossary.ts`: recurring words of early cave inscriptions with English and Tamil glosses.
- `lib/ai.ts`: Anthropic Messages, OpenAI-compatible Chat Completions (OpenAI, OpenRouter, Ollama,
  LM Studio…) and Gemini generateContent. The model gets the transcription with uncertainty marks,
  romanization and glossary hits (optionally the photo) and must return JSON with an English
  translation, modern Tamil, an explanation and uncertainty notes.

## Storage and offline

- **Service worker** (Workbox via vite-plugin-pwa) precaches HTML, JS, CSS, fonts, icons, samples
  and the model (~3.6 MB). Visiting the website also caches the app.
- **IndexedDB** (idb-keyval): saved scans (resized JPEG, thumbnail, reading with corrections, place,
  GPS) and corrections (PNG crop + label). Exports are built client-side with a small ZIP writer.
- **Settings** (theme, AI provider, key) live in localStorage on the device.

## Packaging

- `npm run build` → `dist/` (website `index.html` + app `app.html`, relative paths, deployable in a
  sub-folder) and `dist-native/` (same build with the app as `index.html`) for Capacitor.
- `app/android/` is the Capacitor Android project; `.github/workflows/android.yml` builds a debug APK.

## Writing (`app/src/lib/english.ts`, `dictionary.ts`, `writer.ts`)

English → Tamil → Tamil-Brahmi, offline:

1. **Spell a name** — `englishToTamil` tokenizes Latin letters into vowel and consonant units (longest
   match first: `aa ee oo ai au`, `zh th sh ch ng nj`…), applies English silent-e, then builds Tamil
   syllables. Context rules cover the common Indian-name cases: word-initial `n` → ந, `n` before
   t/d → ந், before k/g → ங், after r/ṣ → ண (Varun, Krishna); doubled `t`/`d` → ட்ட; `rth` → ர்த்த
   (Karthik); `e` before one consonant → ஏ (Ganesh); final `a` → ஆ (Priya); vowel–vowel glides ய/வ.
   Mixed-case Tanglish capitals (L N R T Z) select ள ண ற ட ழ.
2. **Translate words** — `lookupEnglish` matches the phrasebook longest-phrase-first, then single words
   (with a plural `-s` rule); unknown words fall back to spelling by sound and are reported. Online, the
   AI client's `translateToTamil` translates whole sentences and is asked to avoid Grantha letters.
3. **To Brahmi** — `toBrahmi` uses the same tables as the reader (`brahmi.ts`), plus Grantha letters
   mapped to Brahmi ja / ṣa / sa / ha / śa, the au vowel, and ASCII digits as Brahmi digits.

## Carving (`app/src/lib/carve.ts`)

A canvas port of the training generator (`backend/kalmozhi/synth.py`): each akshara is drawn on its own
with Noto Sans Brahmi (baseline wobble, slight rotation, carver-like spacing), the mask is worn by a
noise field and blurred into a V-shaped groove depth, combined with fractal stone texture into a height
field, and lit from one side (Lambert shading). Palettes give granite, sandstone, laterite, chalk-filled
(light letters) and potsherd (shard outline on a dark backdrop). Because it matches the training data,
the reader can read the result back; the Read tab compares the two (“Reader check”). `shareCard` lays
the stone, Tamil and English out as a 1080-px image for sharing.

## Native apps (`app/android`, `app/ios`)

Capacitor 8 wraps `dist-native/` (the app as `index.html`). Plugins: Camera, Geolocation, Filesystem +
Share (share the carved image through the system sheet). The service worker is skipped inside the
native apps (they ship every file). Android uses the SystemBars `--safe-area-inset-*` CSS variables for
edge-to-edge on Android 15+. iOS uses Swift Package Manager; CI builds an unsigned archive on a
`macos-26` runner and zips `Payload/App.app` into an `.ipa`.
