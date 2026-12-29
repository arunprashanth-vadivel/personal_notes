# Personal Notes

A OneNote-style notes app for your Windows laptop and Android phone. Notes sync instantly and are end-to-end encrypted, through your own Google account, at $0. The full plan is in [PLAN.md](PLAN.md).

**Status:** Phase 1 started: notebooks, pages and the editor work in the local demo (see [PLAN.md §14](PLAN.md#14-roadmap-and-milestones)).

## What's here

| Folder | Contents |
|---|---|
| `design/prototype/` | Clickable design prototype: 25 screens (18 laptop, 7 phone) plus a shared sidebar and top bar, linked as one flow, with four themes. [Open it](https://claude.ai/artifact/RurNvG9ZTEQWYa7e72KztR) |
| `app/` | The app: one React + TypeScript codebase, with a Windows shell (`src-tauri/`) and an Android shell (`android/`) |
| `firebase/` | Security rules for the live channel, and emulator config |
| `docs/google-cloud-setup.md` | One-time Google Cloud + Firebase setup (free, about 20 minutes) |

## Run it

You need Node.js 22 or newer. From `app/`:

```sh
npm install
npm run dev          # http://localhost:5173. Open two tabs and click "Start local demo" in each
npm test             # encryption + sync unit tests
npm run test:rules   # Firebase security-rules tests on the local emulator (needs Java and the Firebase CLI)
npx playwright test  # end-to-end tests in Microsoft Edge
npm run build        # type-check + production build
```

For the real laptop ↔ phone sync, first follow [docs/google-cloud-setup.md](docs/google-cloud-setup.md), then run `npm run dev:lan`.

## Desktop and phone builds

- **Windows (Tauri)** needs Rust and the Microsoft C++ Build Tools, once:

  ```sh
  winget install --id Rustlang.Rustup
  winget install --id Microsoft.VisualStudio.2022.BuildTools --override "--quiet --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
  ```

  Then run `npm run tauri dev` (development window) or `npm run tauri build` (`.exe` installer).
- **Android (Capacitor):**
  1. Run `npm run cap:sync`.
  2. Open `app/android` in Android Studio, or run `cd android && ./gradlew assembleDebug`.
  3. Install the APK from `android/app/build/outputs/apk/debug/`.

  If Gradle stops with "Connect timed out" while downloading, run it with `-Djava.net.preferIPv4Stack=true` (on this laptop, Java's IPv6 attempts time out). If an SDK download is cut off partway, delete the half-installed folder under `%LOCALAPPDATA%\Android\Sdk\platforms\` and run the build again.
