# How to build the BrahmiLens apps with GitHub Actions

Everything here works from Windows. GitHub’s own computers build the Android APK and the iPhone IPA,
so you do not need Android Studio or a Mac.

**What you get**

| File | Built by | For |
|---|---|---|
| `BrahmiLens.apk` | **Android app** workflow | Any Android 7.0+ phone. Open it to install. |
| `BrahmiLens-unsigned.ipa` | **iOS app** workflow | iPhone / iPad (iOS 15+), installed with Sideloadly. |
| GitHub Release with both files | **Release** workflow | The website’s “Download APK / IPA” buttons. |
| The website + web app | **Website (GitHub Pages)** workflow | `https://<you>.github.io/brahmilens/` |

---

## 1. Put the code on GitHub

1. Sign in to GitHub and create a new repository named **`brahmilens`**
   (<https://github.com/new>). Leave “Add a README” unticked.
   - Public or private both work. Private repositories use your free Actions minutes, and macOS minutes
     count 10× — about 6–10 minutes per iOS build. Public repositories build for free.
   - If you pick a different name or account, open `app/src/config.ts` and change
     `REPO = 'theflighttechofficial/brahmilens'` to `'<your-account>/<your-repo>'`.
2. Unzip `brahmilens-source.zip` somewhere, for example `C:\Users\<you>\code\brahmilens`.
3. Install Git for Windows if you do not have it: <https://git-scm.com/download/win>.
4. Open **PowerShell** in that folder (Shift + right-click in the folder → “Open PowerShell window here”)
   and run:

   ```powershell
   git init -b main
   git add .
   git commit -m "BrahmiLens 1.0"
   git remote add origin https://github.com/theflighttechofficial/brahmilens.git
   git push -u origin main
   ```

   Git opens a browser window to sign in the first time. (Prefer clicking? GitHub Desktop works too:
   File → Add local repository → choose the folder → Publish repository.)

As soon as the push finishes, the **Tests** and **Website (GitHub Pages)** workflows start by themselves.

## 2. Turn on the website (one time)

1. In the repository, go to **Settings → Pages**.
2. Under **Build and deployment → Source**, choose **GitHub Actions**.
3. Go to the **Actions** tab, click **Website (GitHub Pages)** → **Run workflow** → **Run workflow**.
   (The first automatic run fails if Pages was not switched on yet; this run fixes it.)
4. When it turns green, the site is at `https://theflighttechofficial.github.io/brahmilens/`
   (the link is also shown on the workflow run page).

## 3. Build the Android APK

1. Open the **Actions** tab. If GitHub asks, click **“I understand my workflows, go ahead and enable them.”**
2. Click **Android app** in the left list → **Run workflow** (right side) → **Run workflow**.
3. Wait about 5–8 minutes for the green tick, then open the run.
4. Under **Artifacts**, click **brahmilens-android**. GitHub downloads a `.zip`; inside is
   **`BrahmiLens.apk`**.

**Install it on your phone**

1. Copy `BrahmiLens.apk` to the phone (or open the release link on the phone — see step 5).
2. Tap it. Android asks to allow installs from that app (Chrome or Files) — allow it, go back, tap
   **Install**.
3. If Play Protect warns about an unknown app, tap **More details → Install anyway**. That warning is
   normal for apps that are not from the Play Store.

Every APK from these workflows is signed with the same key, so a newer APK installs over the older one
and keeps your saved readings.

## 4. Build the iPhone / iPad app (IPA)

1. **Actions** tab → **iOS app** → **Run workflow** → **Run workflow**.
2. Wait about 8–15 minutes (it runs on a macOS 26 machine with Xcode 26).
3. Under **Artifacts**, download **brahmilens-ios** and unzip it to get **`BrahmiLens-unsigned.ipa`**.

The IPA is *unsigned* because signing for the App Store needs a paid Apple developer account. A
sideloading tool signs it with your own Apple ID.

**Install it from Windows with Sideloadly**

1. Install **iTunes** and **iCloud** from Apple’s website — the versions from apple.com, *not* the
   Microsoft Store ones. (Sideloadly needs the Apple drivers they include.)
2. Download and install **Sideloadly** from <https://sideloadly.io>.
3. Connect the iPhone with a cable, unlock it and tap **Trust This Computer**.
4. In Sideloadly, drag in `BrahmiLens-unsigned.ipa`, type your Apple ID email, click **Start** and enter
   your Apple ID password when asked. (A spare Apple ID is fine.)
5. On the iPhone: **Settings → General → VPN & Device Management** → tap your Apple ID → **Trust**.
6. On iOS 16 or later also turn on **Settings → Privacy & Security → Developer Mode**, restart when
   asked, and confirm **Turn On** after the restart.
7. Open BrahmiLens from the home screen.

With a free Apple ID the app works for **7 days**, then needs to be signed again: plug in the phone and
press Start in Sideloadly again (your data stays). Free Apple IDs can have up to **3** sideloaded apps
at a time.

**No cable, no 7-day limit?** Use the web app instead: open the website on the iPhone in **Safari** →
**Share** → **Add to Home Screen**. It has every feature, works offline and never expires.

## 5. Publish a release (makes the website’s download buttons work)

The website’s **Download APK** and **Download IPA** buttons point at the *latest GitHub Release*. To
create one:

1. **Actions** tab → **Release** → **Run workflow**.
2. Type a version tag such as **`v1.0.0`** (use a higher number each time: `v1.0.1`, `v1.1.0` …) →
   **Run workflow**.
3. It builds Android and iOS again (about 15 minutes) and then creates the release with both files.
4. Find it under **Releases** on the repository’s main page. Links that always point at the newest
   files:
   - `https://github.com/theflighttechofficial/brahmilens/releases/latest/download/BrahmiLens.apk`
   - `https://github.com/theflighttechofficial/brahmilens/releases/latest/download/BrahmiLens-unsigned.ipa`

Pushing a git tag does the same thing: `git tag v1.0.1` then `git push origin v1.0.1`.

## 6. Netlify (if you keep using it)

Your current site (`majestic-kulfi-333267.netlify.app`) still shows the old version until you update it.

- **Quick:** unzip `brahmilens-website.zip` and drag the folder onto your site’s **Deploys** page in
  Netlify (“Drag and drop your site output folder here”).
- **Automatic:** in Netlify, **Add new site → Import an existing project → GitHub** and pick the
  `brahmilens` repository. `netlify.toml` already sets the base folder (`app`), the build command and
  the publish folder (`dist`). Every push to `main` then redeploys.
- **Rename the address:** Site configuration → **Change site name** → `brahmilens` (if it is free) →
  `https://brahmilens.netlify.app`.

## 7. Optional: your own Android release key (for Google Play)

Not needed for installing the APK yourself. If you want to publish on Google Play later, create a
private key once and give it to GitHub as secrets. You need Java’s `keytool`
(it comes with Android Studio or any JDK, e.g. <https://adoptium.net>):

```powershell
keytool -genkeypair -v -keystore brahmilens-release.jks -alias brahmilens -keyalg RSA -keysize 2048 -validity 10000
[Convert]::ToBase64String([IO.File]::ReadAllBytes("brahmilens-release.jks")) | Set-Clipboard
```

Then in the repository: **Settings → Secrets and variables → Actions → New repository secret**, and add:

| Secret | Value |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | paste (the base64 text from the clipboard) |
| `ANDROID_KEYSTORE_PASSWORD` | the keystore password you chose |
| `ANDROID_KEY_ALIAS` | `brahmilens` |
| `ANDROID_KEY_PASSWORD` | the key password (often the same) |

From then on the Android workflow also produces `BrahmiLens-release.apk` and
`BrahmiLens-release.aab` (upload the `.aab` to Google Play). Keep the `.jks` file and passwords safe —
losing them means you cannot update the Play Store app. Never commit the `.jks` file.

## 8. Update to a new version (for example 1.1)

1. Unzip the new `brahmilens-source.zip` over your existing `brahmilens` folder and let it replace the
   files. Your `.git` folder is not in the zip, so your history stays.
2. In PowerShell in that folder:

   ```powershell
   git add -A
   git commit -m "BrahmiLens 1.1"
   git push
   ```

3. **Tests** and **Website (GitHub Pages)** run by themselves; the website shows the new version a few
   minutes later.
4. **Actions** → **Release** → **Run workflow** → type **`v1.1.0`** → **Run workflow**. When it finishes,
   the website’s download buttons give the new APK and IPA.
5. Android: open the new APK; it installs over the old one (same debug key). iPhone: sideload the new IPA
   with Sideloadly as before.

The trained model is part of the source (`backend/models/`, `app/public/model/`), so you do not need to
train anything. Training it again is optional; see “Model and training” in the README.

## Troubleshooting

| Problem | Fix |
|---|---|
| Workflows don’t appear in Actions | Check the files are in `.github/workflows/` on the `main` branch, then enable Actions in **Settings → Actions → General**. |
| Website workflow fails with “Pages not enabled” | Do step 2, then re-run it. |
| “App not installed” on Android | An older APK signed with another key is installed (e.g. a Play Store or earlier test build). Uninstall it first. |
| iOS build fails at “Archive” | Open the failed step’s log. Re-run once (Swift packages are downloaded from GitHub and may time out). |
| Sideloadly: “Your maximum App ID limit has been reached” | Free Apple IDs allow 10 app IDs per week — wait, or use another Apple ID. |
| iPhone app stops opening after a week | Re-sign it with Sideloadly (free Apple ID limit). |
| Release workflow can’t create a release | **Settings → Actions → General → Workflow permissions** → choose **Read and write permissions**. |

## The workflows at a glance

| Workflow | File | Runs when |
|---|---|---|
| Tests | `.github/workflows/test.yml` | every push to `main` and every pull request |
| Website (GitHub Pages) | `.github/workflows/pages.yml` | every push to `main`, or manually |
| Android app | `.github/workflows/android.yml` | manually, or from Release |
| iOS app | `.github/workflows/ios.yml` | manually, or from Release |
| Release | `.github/workflows/release.yml` | manually (type a version) or when you push a `v*` tag |
