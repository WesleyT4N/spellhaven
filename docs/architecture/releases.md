# Releases and the apps

The game ships three ways, as in Spell VS Steel: a Windows `.exe` (Electron), an Android APK (Capacitor) and the one-file web page (`build:onefile`). Both apps wrap the native build, `dist-native/`, and run the same code as the browser. The Release workflow (`.github/workflows/release.yml`) builds all three and attaches them to a GitHub Release.

```mermaid
flowchart LR
  subgraph builds ["The builds (vite.config.ts)"]
    dev["dev: dist/<br/>index.html, asset files beside it, dev tools on"]
    prod["prod: dist-prod/<br/>the same, dev tools off"]
    native["native: dist-native/<br/>the same, for the apps"]
    onefile["onefile: dist-onefile/<br/>one index.html, assets packed in"]
  end
  dev --> tests["npm run test:e2e, npm run drive"]
  dev --> devpage["dev build page"]
  prod --> page["main build page"]
  onefile --> webhtml["Spellhaven-version-web.html"]
  native --> electron["electron/main.cjs<br/>electron-builder"]
  native --> cap["cap sync android<br/>gradlew assembleDebug"]
  trigger["tag v* pushed,<br/>or run by hand with a version"] --> wf["Release workflow"]
  wf --> win["windows job<br/>npm test, build:native, .exe,<br/>build:onefile as the web page"]
  wf --> and["android job<br/>build:native, cap sync, APK"]
  win --> rel["release job<br/>gh release create v-version"]
  and --> rel
  electron -.-> win
  cap -.-> and
  onefile -.-> win
  rel --> gh["GitHub Release<br/>Spellhaven-version-win.exe (portable)<br/>Spellhaven-version-android.apk<br/>Spellhaven-version-web.html"]
```

| Part | What it is |
| --- | --- |
| `electron/main.cjs` | The Windows app's shell: one window (1280 by 768, black behind the game) that loads `dist-native/index.html`. No menu bar, no preload, no quit button of its own. F11 or Alt+Enter toggles fullscreen. A link opens in the real browser instead of in the window. electron-builder's settings are the `build` key in `package.json`: a portable `.exe` named `Spellhaven-<version>-win.exe`, with `build/icon.ico` as its icon |
| `capacitor.config.json`, `android/` | The Android app: a Capacitor project, app id `com.wesleyt4n.spellhaven`, held in landscape, fullscreen, with a black splash showing the logo. `cap sync android` copies `dist-native/` into it. It has no Capacitor plugins. The phone's Back button is not handled yet: it is not wired to the game's pause |
| `scripts/appicon.py` | Puts the mage from `art-src/appicon/mage.png` in front of a full moon in a dusk sky, which it draws, for `build/icon.ico` (nine sizes from 16 to 256px; those up to 32px are a closer view of his face) and the launcher icons under `android/app/src/main/res/mipmap-*` (a flat square and a round one for old Androids; sky, mage and a one-colour mage for themed icons as the layers of the adaptive icon), and puts the title logo (`assets/ui/title/logo.png`) on black for the splash pictures under `res/drawable*/splash.png`. The game itself never loads these |

Saves are the game's usual `localStorage` (see [Saves](saves.md)), kept by each app: on Windows in Electron's storage for the app, under the user's app data folder, so a newer `.exe` finds them; on Android in the app's WebView.

**Cutting a release.** Run Actions > Release > Run workflow with a version such as `0.2.0`, or push a tag: `git tag v0.2.0 && git push origin v0.2.0`. The version sets the file names and the version inside both apps. The workflow has three jobs:

- `windows` runs `npm test`, `build:native` and electron-builder for the portable `.exe`, then `build:onefile`, copied as `Spellhaven-<version>-web.html`.
- `android` runs `build:native`, `cap sync android` and `./gradlew assembleDebug`, and names the APK `Spellhaven-<version>-android.apk`. Its version code is the workflow's run number. A run by hand with no version may tick `dev_tools`: the job then runs `build:native:dev`, so the APK has the Cheats menu and the frame timer. A release is always the player build.
- `release` runs `gh release create v<version>` on the commit that was built, with the three files and notes generated from the pull requests merged since the last release.

Run by hand with the version left blank, or on a pull request that changes the apps' files (the `paths` list in the workflow: the workflow itself, `electron/`, `android/`, `build/`, `capacitor.config.json`, `vite.config.ts`, `package.json`, `package-lock.json`), it only builds, and keeps the files as workflow artifacts for 30 days. No Release is made.

**Signing.** Nothing is store-signed. The `.exe` is unsigned, so Windows SmartScreen asks for "More info > Run anyway". Android asks to allow installs from the browser or file manager. The APK is signed with a play-test key from the repository secrets `ANDROID_KEYSTORE_B64` (the keystore in base64) and `ANDROID_KEYSTORE_PASSWORD` (key alias `playtest`) when they are set; without them it gets a throwaway debug key, and a newer APK will not install over an older one. Both secrets are set, and the workflow prints the signing certificate of each APK it builds in the job's summary.

**What has been checked.** The Electron window was opened on Linux: the game booted with no errors and read a sound file. The `.exe` has been packaged on Linux but not yet run on Windows. The APK is built by the workflow but has not yet been run on a phone.
