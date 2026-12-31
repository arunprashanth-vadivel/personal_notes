# Troubleshooting: problems already solved in this repo

Check here before debugging from scratch. Each entry gives the symptom, the cause, and the fix that worked.

## Android build (Capacitor + Gradle)

**`Connect timed out (10000ms)` while Gradle downloads the wrapper or dependencies**
- `curl` to the same host works fine and no proxy is set.
- Cause: on this laptop Java tries IPv6 first, and those attempts time out.
- Fix: run Gradle with IPv4 preferred, plus longer timeouts:

  ```sh
  cd app/android
  GRADLE_OPTS="-Djava.net.preferIPv4Stack=true" ./gradlew.bat assembleDebug --console=plain \
    -Djava.net.preferIPv4Stack=true \
    -Dorg.gradle.internal.http.connectionTimeout=60000 -Dorg.gradle.internal.http.socketTimeout=120000
  ```

**Build dies with no error right after `Preparing "Install Android SDK Platform NN"`**
- Cause: the SDK download was cut off. The folder `%LOCALAPPDATA%\Android\Sdk\platforms\android-NN` exists but holds only `.installer/`, with no `android.jar`.
- Fix: delete that half-installed folder and build again. Gradle downloads it fresh. (This happened with platform 37.0.)

**Install the APK on the phone**
1. Turn on USB debugging.
2. Check the phone shows up: `%LOCALAPPDATA%\Android\Sdk\platform-tools\adb.exe devices`.
3. Install: `adb install -r app/android/app/build/outputs/apk/debug/app-debug.apk`.

If `adb devices` lists nothing, the phone isn't connected or hasn't approved this computer. Copying the APK to the phone also works.

**The APK is larger than expected (about 7 MB)**
- Cause: `vite.config.ts` has `build.sourcemap: true`, so about 5.7 MB of `.js.map` is bundled into `assets/public/`.
- Harmless for debug builds. For release builds, turn source maps off (or use `'hidden'` and strip the maps) before `cap:sync`.

**Web changes don't show up in the APK**
- Run `npm run cap:sync` (it builds, then copies `dist/` into `android/`) before Gradle.

## Firebase emulator tests (`npm run test:rules`)

The emulator tests need Java and the Firebase CLI on PATH. They use port 9000. If it's busy, a previous emulator is still running: stop that `java` process.

TypeScript errors we hit in `tests/rules/*.test.ts`, and their fixes:
- **`push()` isn't a Promise (TS2739).** `push()` returns a `ThenableReference`. Wrap it:

  ```ts
  const pushP = (r: DatabaseReference, v: unknown) => Promise.resolve(push(r, v)).then(() => undefined);
  ```
- **`.database()` isn't a `Database` (TS2740).** `@firebase/rules-unit-testing` returns compat instances. Cast them: `ctx.database() as unknown as Database`.
- **`withSecurityRulesDisabled` callback type (TS2345).** It expects `Promise<void>`. Assign results to an outer variable instead of returning them.
- **Invite paths.** Use the `emailKey()` helper (lowercase, `.` → `,`) so test paths match the rules' `auth.token.email` key. Give test users `email_verified: true`.

## End-to-end tests (Playwright)

- They use the installed Microsoft Edge (`channel: 'msedge'`), so don't run `playwright install`.
- Playwright starts its own Vite server on port **5174** (`strictPort`), separate from `npm run dev` on 5173. If 5174 is busy, stop the old server.
- Each test opens fresh tabs. The local demo shares a vault between tabs through `localStorage`, guarded by `navigator.locks`.

## Web app

- **WebCrypto fails on the phone's browser.**
  - WebCrypto needs a secure context: `localhost` or HTTPS.
  - Use `npm run dev:lan` (self-signed HTTPS, via `@vitejs/plugin-basic-ssl`) and accept the certificate warning once.
- **Google sign-in popup errors over the LAN.**
  - Firebase Auth needs the host in **Authentication → Settings → Authorized domains**, and Firebase may refuse a bare IP address there.
  - Fall back to the two-tab local demo.
  - The Android app signs in natively (Phase 1), so it doesn't need this.
- **Vite warns that a chunk is larger than 500 kB.** That's expected for now: about 1 MB, mostly TipTap and Firebase. Code-split when Phase 1 screens land; it's not an error.
- **Google asks to sign in again every 7 days.** The OAuth consent screen was left in "Testing". Set **Audience → Publish app → In production**. The scopes are non-sensitive, so there's no review.

## Windows build (Tauri)

- Rust and the MSVC build tools aren't installed by default. To install them once:

  ```sh
  winget install --id Rustlang.Rustup
  winget install --id Microsoft.VisualStudio.2022.BuildTools --override "--quiet --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
  ```

  Open a new terminal afterwards so `cargo` is on PATH.
- `tauri.conf.json` expects the Vite dev server on port 5173 (`strictPort`), so free the port before `npm run tauri dev`.

## Design prototype (`design/prototype/`)

- It's a Design-type artifact: `canvas.json` plus `*.dc.html` artboards (`<x-dc>`, `sc-for`/`sc-if`, a `DCLogic` class with `renderVals()`). Follow the type's own instructions; they apply to the canvas only.
- A CSS custom property set through an inline style hole (e.g. `style="--c: {{color}}"`) didn't apply. Write the concrete properties instead, e.g. `background` and `box-shadow`.
- Board layout: laptop boards are 1440×900 in a row at y=0; phone boards are 390×844 in a row at y=1340.
