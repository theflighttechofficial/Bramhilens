<div align="center">

<img src="app/public/icons/icon-192.png" alt="BrahmiLens logo" width="96" height="96">

# BrahmiLens · கல்மொழி

**Point your phone at a 2,000-year-old Tamil-Brahmi carving and read it in modern Tamil, fully offline.**

![Platforms](https://img.shields.io/badge/platforms-Web%20%7C%20Android%20%7C%20iOS-b5452f)
![Offline](https://img.shields.io/badge/runs-100%25%20on--device-4f7a3a)
![React](https://img.shields.io/badge/React-19-61dafb)
![Capacitor](https://img.shields.io/badge/Capacitor-8-119eff)
![Model](https://img.shields.io/badge/GlyphNet-364k%20params%20%C2%B7%20189%20classes-8a6d3b)

<img src="docs/screens/preview.jpg" alt="BrahmiLens on a phone: Read, Write, Explore and Learn screens" width="100%">

</div>

---

## Table of contents

- [Overview](#overview)
- [Features](#features)
- [Screenshots](#screenshots)
- [How the reader works](#how-the-reader-works)
- [Install](#install)
- [Quick start for developers](#quick-start-for-developers)
- [Testing](#testing)
- [Native apps](#native-apps)
- [Model and training](#model-and-training)
- [Optional backend API](#optional-backend-api)
- [Deployment](#deployment)
- [Accuracy](#accuracy)
- [Project structure](#project-structure)
- [Tech stack](#tech-stack)
- [Roadmap](#roadmap)
- [Contributing](#contributing)
- [Credits](#credits)
- [License](#license)

## Overview

Tamil was first written about 2,200 years ago in Tamil-Brahmi (Tamiḻi), a script very few people can
read today. BrahmiLens reads it for you.

Take or choose a photo of an inscription. BrahmiLens cleans up the stone, finds each letter and
identifies it with a small neural network. You get the Tamil-Brahmi text, the same text in modern
Tamil, an ISO 15919 romanization and a plain-language meaning. It also works in reverse: type a name
or a short English phrase, and BrahmiLens writes it in Tamil-Brahmi and carves it into a realistic
stone image you can share.

The full pipeline runs **on the device**. Photos never leave the phone and there is no server to run.
If you add your own API key (Claude, OpenAI, Gemini, OpenRouter or a local OpenAI-compatible model),
you also get full sentence translations. Those requests go directly from your device to the provider
you chose.

One codebase produces four deliverables:

| Deliverable | Description | Output |
|---|---|---|
| **Website** | Landing page with a live English to Tamil-Brahmi demo | `app/dist/index.html` |
| **Web app (PWA)** | Installable, offline-capable app for any phone or computer | `app/dist/app.html` |
| **Android app** | Native Capacitor app (`.apk`, optional signed `.aab`) | **Android app** GitHub Action |
| **iPhone / iPad app** | Native Capacitor app (unsigned `.ipa` for sideloading) | **iOS app** GitHub Action |

## Features

### Read: photo to modern Tamil
- On-device image cleanup: illumination flattening, edge-preserving smoothing (guided filter) and
  local contrast (CLAHE), with **Photo / Clarified / Relief / Strokes** views.
- Letter segmentation that attaches vowel signs and the puḷḷi dot to the correct letter and splits
  letters that touch.
- **GlyphNet**, a 364k-parameter CNN that recognizes **189 letter shapes**: 18 consonants × 10 forms,
  plus 9 independent vowels.
- Each letter is colour-coded by confidence (sure, likely, unsure, fixed by you). Tap any box to
  correct it. Faint marks are hidden by default, and you can choose to keep them.
- Results in three tabs: **Reading** (Tamil-Brahmi, modern Tamil, ISO 15919), **Meaning** (offline
  glossary or AI) and **Letters** (per-letter top-5 candidates).

### Write: English or Tamil to Tamil-Brahmi
- **Spell a name.** A sound-based transliterator tuned for Indian names: `th` = த, `zh` = ழ, doubled
  vowels for long vowels, so `Karthik` becomes கார்த்திக் and `Varun` becomes வருண். Capital
  letters (Tanglish) select ள ண ற ட.
- **Translate words.** An offline phrasebook covers greetings, family, nature, places and Sangam
  lines, with a word-for-word fallback. Full sentences use your AI key when you are online.
- Editable Tamil spelling, a letter-by-letter breakdown, Grantha letters mapped to Brahmi
  ja / ṣa / sa / ha, and digits shown as Brahmi numerals.
- **Carve it in stone.** Choose granite cave, sandstone, laterite, chalk-filled or potsherd. The
  carving uses the same renderer as the training data, so the reader can **read your carving back**
  and report the match (for example, "Reader check: 100 % match"). Share it as an image card.

### Explore: famous inscriptions
- Eleven well-known finds, including Mangulam, Arittapatti, Jambai, Pugalur, Keeladi and Porunthal,
  with the dating debates explained, plus Tamil-Brahmi found in Egypt and Thailand.
- List view with filters (cave inscriptions, pots and objects, found abroad) and an offline map.
- Sources for every entry, and a "carve it and let the reader try" button.

### Learn: the script
- Letter quiz with two levels, both directions, streaks and a best score.
- Letter of the day, a Tamil to Tamil-Brahmi converter, the full letter chart, a timeline and an
  explanation of how the reader works.

### Library: your readings
- Save readings with a title, place, notes and GPS location (stored in IndexedDB on the device).
- List, search and map view.
- Export everything as GeoJSON plus images. Your corrections export as a training set for
  fine-tuning the model.

### Everywhere
- First-run onboarding, "Did you know?" facts, light and dark themes.
- Safe-area aware (notches, Android edge-to-edge).
- Works fully offline after the first visit.

## Screenshots

<table>
  <tr>
    <td align="center" width="33%"><img src="docs/screens/home.jpg" alt="Home screen" width="240"><br><sub><b>Home</b>: scan or choose a photo</sub></td>
    <td align="center" width="33%"><img src="docs/screens/read.jpg" alt="Read screen with detected letters" width="240"><br><sub><b>Read</b>: letters boxed and colour-coded by confidence</sub></td>
    <td align="center" width="33%"><img src="docs/screens/write.jpg" alt="Write screen" width="240"><br><sub><b>Write</b>: spell a name or translate words</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screens/carve.jpg" alt="Carve it in stone" width="240"><br><sub><b>Carve</b>: five stone styles, share or read it back</sub></td>
    <td align="center"><img src="docs/screens/explore.jpg" alt="Explore famous inscriptions" width="240"><br><sub><b>Explore</b>: famous finds with sources</sub></td>
    <td align="center"><img src="docs/screens/quiz.jpg" alt="Letter quiz" width="240"><br><sub><b>Learn</b>: letter quiz and letter of the day</sub></td>
  </tr>
</table>

**Desktop app**: a reading with Tamil-Brahmi, modern Tamil and ISO 15919 side by side.

<img src="docs/screens/app-desktop-result.jpg" alt="BrahmiLens desktop reading result" width="100%">

**Website**: landing page with a live carving demo.

<img src="docs/screens/site-desktop.jpg" alt="BrahmiLens website" width="100%">

## How the reader works

```mermaid
flowchart LR
    A[Photo] --> B["Decode + resize<br/>(≤1600 px, EXIF-aware)"]
    B --> C["Vision worker<br/>flatten · guided filter · CLAHE<br/>polarity · top-hat + Otsu"]
    C --> D["Segmentation<br/>components · merge marks<br/>split touching · lines"]
    D --> E["48×48 tiles"]
    E --> F["GlyphNet pool<br/>(up to 4 workers)<br/>top-5 per letter"]
    F --> G["Text<br/>Brahmi ⇄ Tamil ⇄ ISO 15919"]
    G --> H["Meaning<br/>offline glossary ·<br/>AI with your key"]
```

- Image processing and classification run in **Web Workers**, so the UI stays responsive.
- The TypeScript engine in [app/src/engine/](app/src/engine/) is a step-by-step port of the Python
  reference in [backend/kalmozhi/](backend/kalmozhi/). A parity test checks that both produce the
  same letter boxes and classifier tiles (MAE < 1e-4).
- GlyphNet's forward pass is plain TypeScript with BatchNorm folded into the convolutions. Its output
  differs from PyTorch by about 1e-7 at most. Each letter takes about 40 ms on one laptop core.
- Letters below 0.45 confidence are marked "unsure". Letters below 0.30 count as faint marks and are
  left out of the text unless you keep them.

For the full design, see [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Install

| Platform | How |
|---|---|
| **Android** | Download `BrahmiLens.apk` from the latest GitHub Release and open it. |
| **iPhone / iPad** | Open the website in Safari, then Share → **Add to Home Screen** (full offline app). Or sideload `BrahmiLens-unsigned.ipa` with Sideloadly. |
| **Windows / macOS / Linux** | Open the web app in Chrome or Edge and click the install icon in the address bar. |

To build the apps yourself from Windows without Android Studio or a Mac, follow
**[HOW-TO-RUN-ACTIONS.md](HOW-TO-RUN-ACTIONS.md)**.

## Quick start for developers

**Prerequisites:** Node.js 22+, npm. Python 3.12 is needed only for the tests, backend and training.

```bash
cd app
npm install
npm run dev        # http://localhost:5173/ (website) · http://localhost:5173/app.html (app)
```

| Script | What it does |
|---|---|
| `npm run dev` | Start the Vite dev server |
| `npm run build` | Type-check and build `dist/` (website + app + service worker) and `dist-native/` (for Capacitor) |
| `npm run preview` | Serve the production build on port 4173 |
| `npm run lint` | Lint with oxlint |
| `npm run test:unit` | English → Tamil → Tamil-Brahmi writer tests |
| `npm run test:engine` | TypeScript reader vs the Python reference (needs parity fixtures) |
| `npm run android` | Build, sync and open the Android project in Android Studio |
| `npm run ios` | Build, sync and open the iOS project in Xcode (macOS only) |
| `npm run screens` | Regenerate the README and website screenshots |

## Testing

**Unit and parity tests**

```bash
cd app
npm run test:unit
python ../training/make_parity_fixtures.py   # once, to create fixtures
npm run test:engine
```

**End-to-end tests (Playwright + Chrome)**

The suite runs 36 checks. It covers the website demo, onboarding, reading, corrections, saving,
Write (spell, phrasebook, carve, share, read-back), Explore (filters, read-back), the quiz, three AI
API shapes and AI sentence translation. It then **goes offline** and runs reading, writing, carving,
the map and the library again.

```bash
cd app
npm run build
python -m http.server 4173 -d dist &
python tests/mock_ai.py 9911 &
python tests/e2e.py --shots /tmp/shots
```

**Python reference tests**

```bash
cd backend
pip install -r requirements-dev.txt
pytest -q
```

## Native apps

Native apps are Capacitor 8 wrappers around the same web build.

| | Android | iOS |
|---|---|---|
| Target | SDK 36, min SDK 24 (Android 7.0+) | iOS 15+ |
| Toolchain | JDK 21, Gradle | Xcode 26+, Swift Package Manager |
| Local build | `npm run android` | `npm run ios` (macOS only) |
| CI build | **Android app** workflow | **iOS app** workflow (macOS 26 runner) |

Debug APKs are signed with a shared debug key committed at
`app/android/app/brahmilens-debug.keystore` (password `android`). This lets a newer APK install over an
older one and keep saved readings. Release signing uses your own key through GitHub secrets.

## Model and training

The model is trained only on synthetic data. Noto Sans Brahmi glyphs are rendered with HarfBuzz and
then "carved": stroke-width changes, erosion, elastic warp, a stone-texture height map, Lambertian
shading under a random light, groove fill, stains, cracks, blur, noise and perspective jitter.

```bash
pip install -r training/requirements.txt
python training/gen_dataset.py --per-class 250   # 47,250 synthetic carved glyphs
python training/train.py --epochs 10             # → backend/models/glyphnet.{pt,onnx}
python training/export_web.py                    # → app/public/model/glyphnet.{json,bin}
python training/evaluate.py --panels 40          # end-to-end on synthetic inscriptions
python training/make_parity_fixtures.py          # fixtures for npm run test:engine
python training/make_assets.py --native          # icons, splash screens, samples, social card
```

**Fine-tune on real stone.** Export your corrections from the Library, then run:

```bash
python training/finetune_real.py --real brahmilens-corrections.zip
```

## Optional backend API

The app does not need a server. The Python package [backend/kalmozhi/](backend/kalmozhi/) is the
reference implementation, and it includes an optional FastAPI server that exposes the same pipeline
over HTTP.

```bash
# Local
cd backend && pip install -r requirements.txt
uvicorn kalmozhi.api:app --port 8000

# Docker
docker compose up --build        # http://localhost:8000
```

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/health` | Health check |
| `GET` | `/api/glyphs` | Supported glyph table |
| `POST` | `/api/read` | Read an uploaded inscription photo |
| `POST` | `/api/transliterate` | Convert between Tamil, Tamil-Brahmi and romanization |
| `POST` | `/api/explain` | Explain a reading (glossary, optional LLM) |
| `POST` / `GET` | `/api/scans` | Save or list scans |
| `GET` / `DELETE` | `/api/scans/{sid}` | Get or delete one scan |
| `GET` | `/api/scans/{sid}/image` | Image for a scan |
| `POST` | `/api/scans/{sid}/corrections` | Submit letter corrections |
| `GET` | `/api/export/corrections` | Export corrections as a training set |

To enable AI interpretation on the server, set `KALMOZHI_LLM_URL` and `KALMOZHI_LLM_MODEL` to any
OpenAI-compatible endpoint, such as Ollama. See [docker-compose.yml](docker-compose.yml).

## Deployment

The build output is static files, so any HTTPS host works. Paths are relative, so the site also works
from a sub-folder.

- **GitHub Pages:** the **Website (GitHub Pages)** workflow deploys `app/dist` on every push to
  `main`. One-time setup: Settings → Pages → Source: **GitHub Actions**.
- **Netlify:** drag `app/dist` onto <https://app.netlify.com/drop>, or connect the repository.
  [netlify.toml](netlify.toml) is included (base `app`, publish `dist`).
- **Other hosts:** upload the contents of `app/dist`.

**GitHub Actions workflows**

| Workflow | Trigger | Result |
|---|---|---|
| Tests | Push to `main`, pull request, manual | Python tests, writer unit tests, web build |
| Website (GitHub Pages) | Push to `main`, manual | Deployed website and web app |
| Android app | Manual | `BrahmiLens.apk` artifact |
| iOS app | Manual | `BrahmiLens-unsigned.ipa` artifact |
| Release | Tag `v*`, manual | GitHub Release with the APK and IPA |

> [!IMPORTANT]
> The website's download buttons use `REPO` in [app/src/config.ts](app/src/config.ts). If you push to
> a repository other than `theflighttechofficial/brahmilens`, update `REPO` to match.

## Accuracy

| Measure | Result |
|---|---|
| Classifier, held-out synthetic glyphs | **95.9 % top-1**, 99.4 % top-5 (189 classes) |
| End-to-end, synthetic panels, median letter error | **8 %** light wear · 9 % heavy wear |
| Reading back its own carvings (8 words × 5 stones) | 80–100 % match, most at 100 % |
| Speed | About 1.6–2.4 s per photo on a laptop CPU, on-device |

**Known limitations**

- Segmentation is the weakest step on heavily textured, relief-only carvings.
- The small three-dot vowel இ is sometimes missed.
- Real weathered stone is harder than synthetic data. Accuracy on real stone improves once the model
  is fine-tuned on real crops, which is what the correction export is for.

> [!NOTE]
> Readings and translations are machine output. Check with an epigraphist before citing them.

## Project structure

```
brahmilens/
├── app/                      Website + app (React 19, Vite 8, TypeScript), PWA, Capacitor 8
│   ├── index.html            Website entry
│   ├── app.html              App entry
│   ├── src/
│   │   ├── engine/           On-device reader: image processing, segmentation, GlyphNet, workers
│   │   ├── lib/              Brahmi tables, English→Tamil, phrasebook, writer, carving, AI, storage
│   │   ├── data/             Famous inscriptions, facts, letter of the day
│   │   ├── views/            Read, Write, Explore, Learn, Library, Settings
│   │   ├── components/       Viewer, result tabs, quiz, onboarding, sheets
│   │   └── site/             Website script and styles
│   ├── public/model/         Exported GlyphNet weights (JSON + binary)
│   ├── android/  ios/        Capacitor native projects
│   └── tests/                Playwright E2E, mock AI, writer unit tests, engine parity, screenshots
├── backend/
│   ├── kalmozhi/             Python reference pipeline + optional FastAPI server
│   ├── models/               glyphnet.onnx, labels, metrics
│   └── tests/                pytest suite
├── training/                 Synthetic data, training, export, evaluation, assets
├── docs/                     Architecture, research notes, roadmap, screenshots
├── .github/workflows/        Android, iOS, Release, Pages, Tests
└── HOW-TO-RUN-ACTIONS.md     Step-by-step: push, build the apps, install them
```

## Tech stack

| Layer | Technology |
|---|---|
| UI | React 19, TypeScript, Vite 8, vite-plugin-pwa |
| Maps | Leaflet, react-leaflet, world-atlas / Natural Earth |
| Storage | IndexedDB (idb-keyval) |
| Native | Capacitor 8 (camera, filesystem, geolocation, share) |
| On-device ML | Custom TypeScript CNN inference in a Web Worker pool |
| Reference / training | Python, NumPy, OpenCV, PyTorch, ONNX Runtime, HarfBuzz |
| Server (optional) | FastAPI, Uvicorn, Docker |
| AI providers (optional) | Anthropic Claude, OpenAI, Google Gemini, OpenRouter, Ollama / LM Studio |

## Roadmap

Highlights from [docs/ROADMAP.md](docs/ROADMAP.md):

- **Real-stone accuracy:** fine-tune on hand-labelled real glyphs (TBSI dataset) and calibrate
  confidence scores.
- **Better segmentation:** a small learned detector to replace the connected-component heuristics,
  plus manual box editing.
- **Multi-light capture:** a "torch sweep" mode that uses photometric stereo to read shallow grooves.
- **Sync:** optional library sync to the FastAPI server for shared team atlases.
- **Language-model rescoring:** beam search over top-k glyphs with a character n-gram model.

## Contributing

Contributions are welcome, especially labelled photos of real inscriptions and letter corrections.

1. Fork the repository and create a feature branch.
2. Run `npm run lint`, `npm run test:unit` and the relevant Python tests before you open a pull
   request.
3. If you change the reader, keep the TypeScript engine and the Python reference in step, and run
   `npm run test:engine`.

Background reading on the script and prior work is in [docs/RESEARCH.md](docs/RESEARCH.md).

## Credits

- **Fonts:** Noto Sans Brahmi, Noto Serif Tamil, Fraunces, IBM Plex Sans (SIL OFL 1.1).
- **Unicode:** Old Tamil letters from proposal L2/19-402 (Vinodh Rajan, Shriramana Sharma).
- **Inscriptions:** summaries draw on I. Mahadevan's *Early Tamil Epigraphy*, the Tamil Nadu State
  Department of Archaeology and the sources listed in the app.
- **Maps:** outline from Natural Earth via world-atlas; street map © OpenStreetMap contributors.

Built by **The Flight Tech Labs**.

## License

No license file is included yet. Until one is added, all rights are reserved by the authors. Bundled
fonts keep their own SIL Open Font License 1.1.
