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
  with their letter, and a 364k-parameter neural network names each of **189 letter shapes**. Every
  letter is coloured by confidence and can be corrected with a tap; faint marks are hidden but can be kept.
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
python tests/e2e.py --shots /tmp/shots   # 36 checks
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

```bash
cd backend && pip install -r requirements-dev.txt && pytest -q
cd .. && pip install -r training/requirements.txt
python training/gen_dataset.py --per-class 250   # 47,250 synthetic carved glyphs
python training/train.py --epochs 10             # → backend/models/glyphnet.{pt,onnx}
python training/export_web.py                    # → app/public/model/glyphnet.{json,bin}
python training/evaluate.py --panels 40          # end-to-end on synthetic inscriptions
python training/make_parity_fixtures.py          # fixtures for npm run test:engine
python training/make_assets.py --native          # icons, splash screens, samples, social card
python training/finetune_real.py --real brahmilens-corrections.zip
```

The Python package (`backend/kalmozhi`) is the reference implementation; the browser engine in
`app/src/engine` reproduces it step for step. The optional FastAPI server (`uvicorn kalmozhi.api:app`)
exposes the same pipeline over HTTP.

## Accuracy (honest numbers)

| Measure | Result |
|---|---|
| Classifier, held-out synthetic glyphs | **95.9 % top-1**, 99.4 % top-5 (189 classes) |
| End-to-end, synthetic panels, median letter error | **8 %** light wear · 9 % heavy wear |
| Reading back its own carvings (E2E, 8 words × 5 stones) | 80–100 % match, most at 100 % |
| Speed | ~1.6–2.4 s per photo on a laptop CPU, on-device |

Segmentation is the weak point on heavily textured, relief-only carvings, and the small three-dot
vowel இ is sometimes missed. Real weathered stone is harder than synthetic data until the model is
fine-tuned on real crops — the correction export exists for exactly that. Readings and translations
are machine output: check with an epigraphist before citing.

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
training/                synthetic data, training, export, evaluation, assets
docs/                    research notes, architecture, roadmap, screenshots
.github/workflows/       Android app, iOS app, Release, Website (Pages), Tests
HOW-TO-RUN-ACTIONS.md    step-by-step: push, build the apps, install them
```

## Credits

Fonts: Noto Sans Brahmi, Noto Serif Tamil, Fraunces, IBM Plex Sans (SIL OFL 1.1). Unicode Old Tamil
letters from proposal L2/19-402 (Vinodh Rajan, Shriramana Sharma). Inscription summaries draw on
I. Mahadevan’s *Early Tamil Epigraphy*, the Tamil Nadu State Department of Archaeology and the sources
listed in the app. Map outline from Natural Earth via world-atlas; street map © OpenStreetMap
contributors. Built by The Flight Tech Labs.
