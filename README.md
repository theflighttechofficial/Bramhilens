# BrahmiLens · கல்மொழி

**Read and write Tamil-Brahmi — the script of the oldest Tamil inscriptions. Works offline.**

BrahmiLens cleans up a photo of a carving, finds each letter, reads it as Tamil-Brahmi (Tamiḻi) and
gives modern Tamil, a romanization and a plain-language meaning. It also works the other way: type a
name or some English words and it writes them in Tamil-Brahmi, then carves them into a photo-like stone
you can share. Everything runs **on the device** — no server, no upload. With your own API key
(Claude, OpenAI, Gemini, OpenRouter or a local model) you also get full translations.

![BrahmiLens screens](docs/screens/preview.jpg)

| Deliverable | What | Where |
|---|---|---|
| **Website** | Landing page with a live English → Tamil-Brahmi demo, plus the full web app | `app/dist/` (`index.html` = website, `app.html` = app) |
| **Web app** | Installable offline app (PWA) for any phone or computer | “Open app” on the website |
| **Android app** | Native Capacitor app (`.apk`, optional signed `.aab`) | Built by the **Android app** GitHub Action |
| **iPhone / iPad app** | Native Capacitor app (unsigned `.ipa` for sideloading) | Built by the **iOS app** GitHub Action |

**New here? See [HOW-TO-RUN-ACTIONS.md](HOW-TO-RUN-ACTIONS.md)** — push the code, run the Actions,
download the APK and IPA, and install them (from Windows, no Mac needed).

## What it does

- **Read** — scan or pick a photo. The on-device reader clears the stone (illumination flattening,
  edge-preserving smoothing, local contrast), finds the carved strokes, groups vowel signs and the puḷḷi
  with their letter, and a 0.63M-parameter neural network trained on **real Brahmi letters**
  (handwritten scans, and letters modelled on real inscriptions) and simulated carvings names each of
  **189 letter shapes**.
  It also recognises marks that are not letters at all (pits, cracks, grain) and sets them aside.
  Confidences are calibrated; every letter is coloured by confidence and can be corrected with a tap;
  faint marks are hidden but can be kept.
  - *Thorough* reading (default): the photo is read both ways (dark and light letters) and the reading
    that looks most like letters is kept; unsure letters are read again, slightly turned.
  - *Fast* reading: one pass. *Strict checking* flags every letter below 70 % confidence (normally 45 %).
- **Write** — English or Tamil to Tamil-Brahmi:
  - *Spell a name*: a sound-based transliterator tuned for Indian names (th = த, zh = ழ, long vowels,
    `Karthik` → கார்த்திக், `Varun` → வருண்), with Tanglish capitals for ள ண ற ட.
  - *Translate words*: an offline phrasebook (greetings, family, nature, places, Sangam lines) with
    word-for-word fallback; whole sentences via your AI key when online.
  - Editable Tamil spelling, a letter-by-letter breakdown, Grantha letters mapped to Brahmi ja/ṣa/sa/ha,
    and digits as Brahmi numerals.
  - **Carve it**: granite, sandstone, laterite, chalk-filled or potsherd, rendered like the training data
    — so the reader can **read your carving back** (“Reader check: 100 % match”). Share as an image card.
- **Explore** — eleven famous finds, from Mangulam, Arittapatti, Jambai and Pugalur to Keeladi and
  Porunthal (with the dating debates explained) and the Tamil-Brahmi found in Egypt and Thailand. List
  and offline map, sources for every entry, and “carve it & let the reader try”.
- **Learn** — letter quiz (two levels, both directions, streaks and best score), letter of the day,
  Tamil → Tamil-Brahmi converter, the full chart, a timeline and how the reader works.
- **Library** — save readings with title, place, notes and GPS (IndexedDB). List, search, map, export
  everything as GeoJSON + images; corrections export as a training set.
- **AI with your key (optional)** — Claude, OpenAI, Gemini, OpenRouter or any OpenAI-compatible local
  server. Requests go straight from the device to the provider.
- First-run onboarding, “Did you know?” facts, light and dark themes, safe-area aware (notches,
  Android edge-to-edge), works fully offline after the first visit.

## Install

- **Android:** download `BrahmiLens.apk` from the latest GitHub Release and open it.
- **iPhone / iPad:** open the website in Safari → Share → **Add to Home Screen** (full offline app),
  or sideload `BrahmiLens-unsigned.ipa` with Sideloadly (see the how-to).
- **Windows / Mac / Linux:** open the web app in Chrome or Edge → install icon in the address bar.

## Deploy the website

The build is static files; any HTTPS host works.

- **GitHub Pages:** the **Website (GitHub Pages)** workflow deploys `app/dist` on every push to `main`
  (one-time: Settings → Pages → Source: GitHub Actions).
- **Netlify:** drag `app/dist` onto <https://app.netlify.com/drop>, or connect the repo (`netlify.toml`
  is included: base `app`, publish `dist`).
- Anything else: upload the contents of `app/dist` (relative paths, works in a sub-folder).

If your GitHub repository is not `theflighttechofficial/brahmilens`, change `REPO` in
[`app/src/config.ts`](app/src/config.ts) so the website’s download buttons point at your releases.

## Develop

```bash
cd app
npm install
npm run dev            # http://localhost:5173/ (website) · /app.html (app)
npm run build          # dist/ (website + app + service worker) and dist-native/ (for Capacitor)
npm run test:unit      # English → Tamil → Tamil-Brahmi writer tests
npm run test:engine    # TypeScript reader vs the Python reference (needs fixtures, see below)
```

End-to-end test (Playwright + Chrome): serve `dist`, start the mock AI provider, run the suite. It
checks the website demo, onboarding, reading, corrections, saving, Write (spell, phrasebook, carve,
share, read-back), Explore (filters, read-back), the quiz, three AI API shapes and AI sentence
translation — then **goes offline** and reads, writes, carves, opens the map and library again.

```bash
python -m http.server 4173 -d dist &     # from app/
python tests/mock_ai.py 9911 &
python tests/e2e.py --shots /tmp/shots   # 38 checks
python tests/screens.py                  # regenerate README / website screenshots
```

### Native apps locally

```bash
cd app
npm run android        # build + sync + open Android Studio (Run, or Build → Build APK)
npm run ios            # macOS only: build + sync + open Xcode
```

The iOS project uses Swift Package Manager (Capacitor 8, Xcode 26+, iOS 15+). Android targets SDK 36,
min SDK 24, JDK 21. Debug APKs are signed with a shared debug key committed in
`app/android/app/brahmilens-debug.keystore` (password `android`) so updates install over each other;
release signing uses your own key via GitHub secrets.

## Model and training (Python)

The trained model ships in the repository (`backend/models/glyphnet.{pt,onnx}`, `app/public/model/`), so
none of this is needed to build the apps. To retrain, fine-tune or check it:

```bash
cd backend && pip install -r requirements-dev.txt && pytest -q
cd .. && pip install -r training/requirements.txt

# 1. data: real letters from public GitHub datasets (pinned commits; images are not redistributed),
#    synthetic carved glyphs, real letter shapes carved into stone, and "not a letter" tiles
python training/real_data.py fetch
python training/real_data.py build                 # → training/data/real.npz (train / val / test splits)
python training/gen_dataset.py --per-class 250     # → training/data/synth.npz (47,250 carved font glyphs)
python training/gen_dataset.py --from-real training/data/real.npz --per-mask 2 --out training/data/real_carved.npz
python training/gen_noise.py                       # → training/data/noise.npz

# 2. train (two stages, as for the shipped model; about 2 h on two CPU cores)
python training/train.py --arch wide --strong-aug --epochs 14 --out training/runs/wide1 \
  --data training/data/synth.npz,training/data/real_carved.npz --real training/data/real.npz
python training/train.py --arch wide --strong-aug --epochs 4 --lr 1e-3 --out training/runs/wide2 \
  --init training/runs/wide1/glyphnet.pt --real training/data/real.npz \
  --data training/data/synth.npz,training/data/real_carved.npz,training/data/noise.npz
cp training/runs/wide2/glyphnet.* training/runs/wide2/labels.json training/runs/wide2/metrics.json backend/models/

# 3. export, evaluate, test
python training/export_web.py                      # → app/public/model/glyphnet.{json,bin}
python training/eval_real.py backend/models/glyphnet.pt   # held-out real letters, fast + thorough
python training/evaluate.py --panels 40            # end-to-end on synthetic inscriptions, fast + thorough
python training/make_parity_fixtures.py            # fixtures for npm run test:engine
python training/make_assets.py --native            # icons, splash screens, samples, social card
python training/finetune_real.py --real brahmilens-corrections.zip   # your own corrections from the app
```

`train.py` keeps the epoch with the best mix of synthetic and real validation accuracy, fits a
temperature on held-out letters and folds it into the last layer (calibrated confidences), and writes
the real test scores to `metrics.json`. If a run is interrupted, add `--resume`.

The Python package (`backend/kalmozhi`) is the reference implementation; the browser engine in
`app/src/engine` reproduces it step for step. The optional FastAPI server (`uvicorn kalmozhi.api:app`)
exposes the same pipeline over HTTP.

## Accuracy (honest numbers)

Real letters the model never saw in training (top-1, `training/eval_real.py`; v1.0 = the previous,
font-only model):

| Test set | Letters | v1.0 | v1.1 fast | v1.1 thorough |
|---|---|---|---|---|
| Handwritten Brahmi scans | 460 | 55.4 % | **95.2 %** | 94.6 % |
| Ashokan Brahmi, 5 writers never seen | 409 | 24.0 % | **99.0 %** | 99.5 % |
| Sri Lankan Early Brahmi (GAN from real inscriptions) | 882 | 59.6 % | **100 %** | 100 % |
| Real inscription photo crops (Sri Lanka) | 454 | 25.1 % | **50.0 %** (top-5 69 %) | 51.1 % |
| Phone photos of letters written on paper | 115 | 13.9 % | **87.8 %** | 87.8 % |
| **Mean** | | 35.6 % | **86.4 %** | **86.6 %** |

| Measure | Result |
|---|---|
| Font glyphs, held-out synthetic carvings (7,560) | 94.6 % top-1, 99.2 % top-5 (v1.0: 95.0 %) |
| Calibration (expected calibration error) | 0.006 after temperature scaling (0.066 before) |
| End-to-end, synthetic panels, letter error rate (light · heavy wear) | thorough **27 % · 22 %**, fast 36 % · 30 % (v1.0 model: 46 % · 39 %) |
| End-to-end, median letter error per panel | thorough **7 % · 8 %**, fast 8 % · 10 % |
| App sample stones (5), text match | thorough 97 %, fast 86 % |
| Reading back its own carvings (E2E, 8 words × 5 stones) | 80–100 % match, most at 100 % |
| Speed, 2-core test machine | fast 1.7–3.8 s per photo, thorough 3.5–5.8 s (more cores: faster) |

Real stone is still the hard case: on real inscription photo crops the right letter is the first guess
half the time and in the top five 69 % of the time, and the Tamil-only letters ḻ ḷ ṟ ṉ ṅ have no real
training examples yet. Segmentation is the weak point on heavily textured, relief-only carvings, and
the small three-dot vowel இ is sometimes missed. Every correction you make can be exported as training
data. Readings and translations are machine output: check with an epigraphist before citing.

## Repository layout

```
app/                     website + app (React 19, Vite 8, TypeScript), PWA, Capacitor 8
  index.html             website            app.html   the app
  src/engine/            on-device reader (image processing, segmentation, neural network, workers)
  src/lib/               Brahmi tables, English→Tamil, phrasebook, writer, stone carving, AI, storage
  src/data/              famous inscriptions, facts, letter of the day
  src/views/             Read, Write, Explore, Learn, Library, Settings
  src/site/              website script and styles
  android/  ios/         Capacitor native projects
  tests/                 Playwright E2E, mock AI, writer unit tests, engine parity, screenshots
backend/kalmozhi/        Python reference pipeline + optional FastAPI server
training/                real + synthetic data, training, export, evaluation, assets
docs/                    research notes, architecture, roadmap, screenshots
.github/workflows/       Android app, iOS app, Release, Website (Pages), Tests
HOW-TO-RUN-ACTIONS.md    step-by-step: push, build the apps, install them
```

## Credits

Training data (real letters, used only to train the model; images are not redistributed): handwritten
Brahmi (RuthvikAnupati), Ashokan Brahmi handwriting (PranavRajnish), BrahmiGAN and Sri Lankan inscription
crops (Upadhya12), phone photos of written letters (Yash-Kashyap) and Ashokan pillar stroke masks
(sandhu-sandeep), all on GitHub. Details and pinned commits: `docs/RESEARCH.md` and
`training/real_data.py`. None of these repositories states a licence; check with their authors before
commercial use.

Fonts: Noto Sans Brahmi, Noto Serif Tamil, Fraunces, IBM Plex Sans (SIL OFL 1.1). Unicode Old Tamil
letters from proposal L2/19-402 (Vinodh Rajan, Shriramana Sharma). Inscription summaries draw on
I. Mahadevan’s *Early Tamil Epigraphy*, the Tamil Nadu State Department of Archaeology and the sources
listed in the app. Map outline from Natural Earth via world-atlas; street map © OpenStreetMap
contributors. Built by The Flight Tech Labs.
