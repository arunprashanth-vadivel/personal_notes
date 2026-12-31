---
name: personal-notes
description: >-
  How to work on the Personal Notes app: an end-to-end-encrypted, OneNote-style notes app for one person's Windows laptop (Tauri) and Android phone (Capacitor). It syncs through the owner's own Google account (Firebase Realtime Database for instant updates, Google Drive appDataFolder for permanent copies), and running it must cost $0. Use this skill for any task in this repository, such as building a feature from PLAN.md, fixing a bug, or changing the encryption, sync engine, Firebase security rules, theme tokens or design prototype. It also covers running or fixing tests, building the Windows installer or Android APK, updating PLAN.md or the Google setup guide, and answering "what's done / what's next". Use it even when the request doesn't name the project, e.g. "add tags to pages", "why didn't my phone update", "build the APK", "proceed with the next phase".
---

# Personal Notes

A OneNote-style notes app for **one person**: a Windows laptop and an Android phone, kept in sync through the owner's Google account. There is no server of our own. Everything is encrypted on the device before it leaves.

Where the truth lives:
- **PLAN.md** (repo root): the master plan, and what to read before building anything. It records each decision and its reason. Key sections:
  - §3 features; §4 design system; §7 tech stack; §9 how sync works; §10 encryption; §11 data model.
  - §13 project structure; §14 roadmap with the phase checklists; §18 cost; §20 next steps; §21 revision history.
- **README.md**: how to run and build.
- **docs/google-cloud-setup.md**: the owner's one-time Firebase and Google Cloud setup, plus the "$0 checks".
- `references/architecture.md` (in this skill): the encryption formats, sync engine, relays, cloud stores and security rules in detail. Read it before changing anything under `app/src/features/crypto`, `app/src/features/sync` or `firebase/`.
- `references/troubleshooting.md` (in this skill): errors we've already hit and their fixes. Check it before debugging builds, emulator tests or TypeScript errors in tests.

## Non-negotiables

These are the owner's decisions. Each has a reason behind it, so keep to them even when a shortcut looks tempting.

1. **Cost stays at $0.** Use only free tiers:
   - Firebase **Spark** plan, with Realtime Database and Google sign-in;
   - the Google Drive API on the `drive.appdata` scope.

   Never add a billing account, never suggest the Blaze plan, and add no paid API, hosted backend or server of our own. The owner said this plainly and repeatedly. If a feature seems to need a server, a Cloud Function or a paid service, look for a client-only design first (the plan already has some, e.g. §11.4 sharing through Firebase rules). If there's none, tell the owner the trade-off; don't add one quietly.
2. **End-to-end encryption, no exceptions.**
   - Every byte sent to Firebase or Drive goes through `seal()` (`app/src/features/crypto/envelope.ts`).
   - The cloud only ever holds ciphertext, and the tests check it: they assert that the stored data doesn't contain the plaintext.
   - Don't log plaintext, keys, passphrases or recovery keys.
   - Don't lower the Argon2id settings (`DEFAULT_KDF`: 64 MiB, 3 iterations) outside tests.
   - Encrypt metadata too, such as titles, tags and the notebook tree. The only plaintext in the cloud is opaque ids and timestamps.
3. **Formats are versioned. Never change one in place.**
   - Versioned formats: envelope v1, live frame v1, vault manifest v1, and the key-derivation labels `pn/data/v1/…` and `pn/wrap/v1/…`.
   - The owner's existing notes depend on them, and a silent change makes their data unreadable.
   - To change one, add a new version, keep reading the old one, and add a test that the old data still opens.
   - The same goes for the Drive file name pattern and the `SealContext` strings, because they are part of the authenticated data.
4. **The owner's privacy.**
   - Their name and email never go into requests to outside services.
   - Never commit `.env.local`, `google-services.json`, keystores (`*.jks`, `*.keystore`) or `.claude/settings.local.json`. They're in `.gitignore`; keep it that way.
   - The `VITE_FIREBASE_*` values identify the project but aren't secrets. They still stay in `.env.local`.
5. **Commit or push only when the owner asks.** If you're on `main` and they ask for a PR, branch first.

## Repository map

| Path | What it is |
|---|---|
| `PLAN.md`, `README.md`, `docs/` | Plan, run instructions, Google setup guide |
| `design/prototype/` | Clickable design prototype (`canvas.json` plus one `*.dc.html` per screen), published as a Design-type artifact. Follow the Design type's own instructions when editing it |
| `firebase/database.rules.json`, `firebase/firebase.json` | Realtime Database security rules; emulator config (port 9000) |
| `app/src/features/crypto/` | Vault (passphrase + recovery key → master key), key derivation, sealed envelopes |
| `app/src/features/sync/engine.ts` | `DocSync`: keeps one Yjs document in sync (live channel + Drive) |
| `app/src/features/sync/live/` | Live relays: `FirebaseRelay` (real), `BroadcastRelay` (two-tab demo), `MemoryRelayHub` (tests) |
| `app/src/features/sync/cloud/` | Permanent stores: `GoogleDriveStore` (real), `LocalStorageCloud` (demo), `MemoryCloud` (tests) |
| `app/src/features/spike/` | Phase 0 spike screen: sign-in, vault create/unlock, one synced TipTap editor |
| `app/src/theme/tokens.ts`, `app/src/index.css` | Design tokens for 4 themes → `--pn-*` CSS variables → Tailwind classes |
| `app/tests/` | `*.test.ts` unit tests, `rules/` emulator tests, `e2e/` Playwright tests |
| `app/src-tauri/` | Windows shell (Tauri 2, NSIS installer, id `com.personalnotes.app`) |
| `app/android/` | Android shell (Capacitor 9, id `com.personalnotes.app`, compile/target SDK 37, min 26) |

New features go in `app/src/features/<feature>/`, following PLAN.md §13.

## Commands

Run these from `app/`. You need Node 22+. The emulator tests and the Android build also need Java. The rules tests need the Firebase CLI. The Windows build needs Rust and the MSVC build tools.

```sh
npm run dev          # http://localhost:5173 ("Start local demo" in two tabs = full sync with no Google account)
npm run dev:lan      # https://<laptop-ip>:5173, self-signed cert, for testing from the phone's browser
npm test             # unit tests: encryption + sync engine (fast, ~3 s)
npm run test:rules   # Firebase rules + real FirebaseRelay on the local emulator (project demo-personal-notes)
npx playwright test  # end-to-end in the installed Microsoft Edge (own server on port 5174)
npm run build        # tsc --noEmit + vite build
npm run cap:sync     # build, then copy the web app into app/android
cd android && ./gradlew.bat assembleDebug   # → android/app/build/outputs/apk/debug/app-debug.apk
npm run tauri dev    # Windows dev window (needs Rust)
npm run tauri build  # Windows .exe installer (needs Rust)
```

`scripts/verify.sh` (in this skill) runs the standard checks in order and stops at the first failure: type-check, unit tests, rules tests, then the build. Add `--e2e` to include Playwright. Run it before reporting a change as done:

```sh
bash .claude/skills/personal-notes/scripts/verify.sh          # from the repo root
bash .claude/skills/personal-notes/scripts/verify.sh --e2e
```

## How sync works, in one screen

Read `references/architecture.md` for the details. These are the invariants to keep:

- **One Yjs document per page** (`kind: 'pg'`) and **one for the notebook tree** (`kind: 'ws'`). Yjs does the merging, so there are no conflict dialogs and nothing is lost.
- **Live channel (instant):**
  - Local changes are batched for about 50 ms, framed as `[v1][sentAt][update]`, sealed, then pushed to `live/{uid}/{docId}` in Firebase.
  - The other device merges them in well under a second.
- **Drive (permanent):**
  - About 30 s after edits, each device writes its **own** file, `<kind>.<docId>.<deviceId>`, in the hidden appDataFolder.
  - It reads everyone's files and never writes another device's file, so uploads can't conflict.
- **No ping-pong:** changes received from elsewhere are applied with `REMOTE_ORIGIN`. Because of that origin they're never re-sent or re-uploaded. Keep this property in any new code path that applies remote data.
- **Drive is the source of truth; the live channel only speeds things up.** When the live channel is offline, Drive is polled (every 10 s). Live messages are pruned after 7 days. A fresh install restores everything from Drive alone.

## Making a change

1. **Read the relevant PLAN.md section first.** Most "how should this work" questions are already answered there, with reasons. If the request contradicts the plan, point that out and agree the change with the owner rather than drifting from the plan silently.
2. **Write the test alongside the code.**
   - Sync or encryption: add cases to `tests/sync.test.ts` or `tests/crypto.test.ts`.
     - Use `MemoryRelayHub` and `MemoryCloud` to fake two devices; copy the setup the existing tests use.
     - Use `FAST_KDF` (`memoryKiB: 1024, iterations: 1`) so tests stay fast. Never use it in app code.
   - Security rules: edit `firebase/database.rules.json` and add both an **allowed** and a **denied** case to `tests/rules/rules.test.ts`, then run `npm run test:rules`. Remind the owner that rules go live only after `firebase deploy --only database` from `firebase/`.
   - UI flows: a Playwright test in `tests/e2e/` (it uses Edge, so there's nothing to download).
3. **Build UI from the design system** (PLAN.md §4; the prototype in `design/prototype/`):
   - Use the token-backed Tailwind classes: `bg-bg`, `bg-surface`, `bg-surface-2`, `bg-sidebar`, `text-text`, `text-muted`, `border-border`, `text-accent`, `bg-accent-soft`, `text-live`, `shadow-soft`, `shadow-ring`, `rounded-card`, `rounded-dialog`, `rounded-input`.
   - Use the classes `.bg-btn`, `.bg-grad` and `.dot-grid`.
   - Don't hard-code colors. A new color becomes a token in `tokens.ts` for **all four themes** (light, dark, aurora, amoled) and is mapped in `index.css`.
   - The look is "calm futuristic": quiet surfaces, a violet-to-cyan accent, Inter, generous spacing, and motion that respects `prefers-reduced-motion`.
   - Check every new screen in all four themes.
4. **Verify before saying it's done.**
   - Run `verify.sh`.
   - For visible changes, also look at the screen: `npm run dev`, or a Playwright screenshot.
   - If something can only be checked on the real phone or laptop with a real Google account, say so plainly. Don't imply it was tested.
5. **Keep PLAN.md honest.**
   - Tick the §14 checklist items you've actually finished, and say what's still waiting.
   - Update §20 "Next steps".
   - When the plan itself changes (a decision, scope or estimate), add a row to §21 and bump the version.
   - Check that links and anchors still resolve.

## Reporting to the owner

The owner uses this app personally and isn't necessarily following every technical detail:
- Write in plain language.
- Split the report into **"Done and verified"** (with the test or build evidence) and **"Waiting on you"** (e.g. Google setup steps, installing Rust, plugging in the phone, reviewing the design).
- Link the files you changed.
- Say what failed and why, and what you did about it.
- Don't pad the report.
