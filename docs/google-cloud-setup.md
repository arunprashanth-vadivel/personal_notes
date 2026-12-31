# One-time Google setup (Google Drive only)

About 15 minutes, done once. Everything here is on Google's **free** tiers.

> **$0 rule:** if any screen asks for a credit card, a billing account, or to move the project to a paid ("Scaled") tier, **stop and cancel**. Nothing in this guide needs one. Without a billing account, Google cannot charge you. The Drive API's free Standard Tier needs no card, and a notes app uses a tiny fraction of its daily limits.

What you'll end up with:
- A Google Cloud project with the **Google Drive API** turned on. Your encrypted notes live in the hidden app folder of your own Drive.
- Two **sign-in clients**: one for the browser/laptop, one for the Android app.
- An `app/.env.local` file holding the browser client ID. It isn't a secret.

There is no Firebase and no server (PLAN.md §9, version 8).

---

## Part A: Create the project

1. Open <https://console.cloud.google.com/projectcreate>, signed in with the Google account your notes will live in.
2. Name: `Personal Notes`. Parent: **No organisation**. Click **Create**.

The project made on 2026-12-31 is `personal-notes-519210`.

## Part B: Turn on the Drive API

1. Open **APIs and services → Library**, search for **Google Drive API**, and click **Enable**.

## Part C: The sign-in screen (Google Auth Platform)

1. Open **Google Auth Platform → Get started**.
2. App name `Personal Notes`, support email: your own. **Audience: External.** Contact email: your own.
3. Agree to the Google API Services User Data Policy and click **Create**.
4. **Data access → Add or remove scopes:** add `openid`, `.../auth/userinfo.email`, `.../auth/userinfo.profile` and `.../auth/drive.appdata`. Save.
5. **Audience → Publish app → In production.** In "Testing", Google signs you out every 7 days. Google may show an "unverified app" screen when you sign in: click **Advanced → Go to Personal Notes**. That's expected for an app only you use.

## Part D: Sign-in clients

In **Google Auth Platform → Clients → Create client**:

1. **Web application**, name `Personal Notes web`.
   - Authorised JavaScript origins: `http://localhost:5173`
   - No redirect URIs. Copy the **Client ID**.
2. **Android**, name `Personal Notes Android`.
   - Package name: `com.personalnotes.app`
   - SHA-1 certificate fingerprint of the project's debug key (`app/android/app/pn-debug.keystore`, git-ignored):
     `16:67:82:C3:36:0B:BE:37:C0:39:D0:A7:03:63:94:57:D3:2E:92:6F`
   - No ID to copy: Google recognises the app by its package name and key.

If you ever make a new debug key, read its SHA-1 with `cd app/android && .\gradlew.bat signingReport` and update the Android client.

## Part E: Fill in `app/.env.local`

Copy `app/.env.example` to `app/.env.local` and set:

```
VITE_GOOGLE_WEB_CLIENT_ID=<the web client ID from Part D>
```

`.env.local` is git-ignored. Never commit it.

## Part F: Try it, laptop ↔ phone

1. **Laptop:** in `app`, run `npm run dev`, open <http://localhost:5173> in Edge, click **Sign in with Google** and create your notes passphrase. Save the recovery key somewhere safe.
2. **Phone:** in `app`, run `npm run build`, `npx cap sync android`, then in `android` run `.\gradlew.bat assembleDebug "-Djava.net.preferIPv4Stack=true"`. Uninstall any older Personal Notes app first (its signing key was different), then install `android/app/build/outputs/apk/debug/app-debug.apk`.
3. On the phone, sign in with the **same** Google account and unlock with the same passphrase.
4. Type on one device: the change shows on the other within about 5–10 seconds.

The Windows app (Tauri) needs its own desktop sign-in, which isn't built yet; use the browser on the laptop for now.

## Checking that it's still $0

- **Billing** in the Cloud console should say the project has **no billing account**.
- **APIs and services → Google Drive API → Quotas** shows your usage against the free Standard Tier.
