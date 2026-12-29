# One-time Google setup (Firebase + Google Drive)

About 20 minutes, done once. Everything here is on Google's **free** tiers.

> **$0 rule:** if any screen asks for a credit card, a billing account or an upgrade to the "Blaze" plan, **stop and cancel**. Nothing in this guide needs one. Without a billing account, Google cannot charge you.

What you'll end up with:
- A free **Firebase** project, which gives you the live channel (Realtime Database) and Google sign-in.
- The **Google Drive API** turned on in the same project, for the encrypted permanent copies.
- An `app/.env.local` file holding the project's IDs. They aren't secrets.

---

## Part A: Create the Firebase project

1. Open <https://console.firebase.google.com> and sign in with the Google account your notes will live in.
2. Click **Create a project**.
   - Name: `personal-notes` (any name works).
   - **Turn off Google Analytics.** It isn't needed.
   - Click **Create project**.
3. In the bottom-left corner the plan should read **Spark (no-cost)**. Leave it that way.

This also creates a Google Cloud project with the same name. You'll use it in Part D.

## Part B: Turn on the Realtime Database (the live channel)

1. In the left menu, open **Build → Realtime Database → Create Database**.
2. **Location:** choose the one closest to you (for India, **Singapore (asia-southeast1)**).
3. **Security rules:** choose **Start in locked mode**, then click **Enable**.
4. Copy the database URL shown at the top. It looks like `https://personal-notes-xxxx-default-rtdb.asia-southeast1.firebasedatabase.app`.

The real rules are uploaded from this repository in Part E.

## Part C: Turn on Google sign-in and register the app

1. Open **Build → Authentication → Get started**.
2. On the **Sign-in method** tab, choose **Google**, switch it on, pick your support email, then click **Save**.
3. Open **Settings → Authorized domains**. `localhost` is already listed. Keep it.
4. Click the gear icon (**Project settings**), then **General → Your apps**, then the **Web** icon (`</>`).
   - Nickname: `Personal Notes`.
   - Leave **Firebase Hosting** off, then click **Register app**.
   - Copy the `firebaseConfig` values (apiKey, authDomain, databaseURL, projectId, appId) into `app/.env.local` (see Part F).

## Part D: Google Cloud (the same project): Drive API and OAuth

1. Open <https://console.cloud.google.com> and pick **the same project** in the project picker at the top.
2. Turn on the Drive API: go to **APIs & Services → Library**, search for **Google Drive API**, then click **Enable**.
3. Open **Google Auth Platform**. (Older consoles call it "OAuth consent screen".) If it asks you to get started, fill in:
   - **Branding:** app name `Personal Notes`, your email as the support and developer contact. **Don't upload a logo.** A logo would trigger a review by Google.
   - **Audience:** user type **External**. Then click **Publish app** so the status reads **In production**.
     - *Why:* apps left in "Testing" make you sign in again every 7 days.
   - **Data Access → Add or remove scopes.** Add:
     - `openid`
     - `.../auth/userinfo.email`
     - `.../auth/userinfo.profile`
     - `.../auth/drive.appdata` (the hidden app folder only)

     All four are **non-sensitive**, so Google doesn't need to review the app.
4. **Clients.** Firebase already created a **Web client (auto created by Google Service)**. Open it and, under **Authorized JavaScript origins**, add:
   - `http://localhost:5173`
   - `https://localhost:5173`

   Copy its **Client ID** into `VITE_GOOGLE_WEB_CLIENT_ID`.
5. **Create client → Desktop app**, named `Personal Notes – Windows`. Copy its Client ID into `VITE_GOOGLE_DESKTOP_CLIENT_ID`. The Windows app uses it from Phase 1.
6. The **Android client** comes later, in Phase 1. It needs the SHA-1 fingerprint of your app-signing key:
   - package name `com.personalnotes.app`
   - get the SHA-1 with `keytool -list -v -keystore <your keystore>`

## Part E: Upload the security rules

From a terminal in the project folder:

```sh
cd firebase
firebase login                   # opens the browser once
firebase use --add               # pick your project and type the alias: default
firebase deploy --only database  # uploads database.rules.json
```

You can test the rules any time without touching the real database: run `cd app && npm run test:rules`.

## Part F: Fill in `app/.env.local`

Copy `app/.env.example` to `app/.env.local` and fill it in:

```ini
VITE_FIREBASE_API_KEY=AIza...
VITE_FIREBASE_AUTH_DOMAIN=personal-notes-xxxx.firebaseapp.com
VITE_FIREBASE_DATABASE_URL=https://personal-notes-xxxx-default-rtdb.asia-southeast1.firebasedatabase.app
VITE_FIREBASE_PROJECT_ID=personal-notes-xxxx
VITE_FIREBASE_APP_ID=1:1234567890:web:abc123
VITE_GOOGLE_DESKTOP_CLIENT_ID=1234567890-xxxx.apps.googleusercontent.com
VITE_GOOGLE_WEB_CLIENT_ID=1234567890-yyyy.apps.googleusercontent.com
```

`.env.local` is git-ignored. These values identify your project but grant no access by themselves: the security rules and the encryption protect your notes.

## Part G: Try the spike, laptop ↔ phone

1. On the laptop, run `cd app && npm run dev:lan`. It prints an address like `https://192.168.1.20:5173`.
2. In the Firebase console, open **Authentication → Settings → Authorized domains** and add that IP address (`192.168.1.20`).
   - If Firebase won't accept an IP address there, use the two-tab demo below for now. Phase 1's Android app signs in natively and doesn't need this step.
3. On the laptop, open `https://localhost:5173` and accept the certificate warning. Click **Sign in with Google**, create your notes passphrase, and save the recovery key it shows.
4. On the phone, on the same Wi-Fi, open `https://192.168.1.20:5173`.
   - Accept the certificate warning. It's your own laptop's self-signed certificate.
   - Sign in with the same Google account and enter the passphrase.
5. Type on either device. The other one updates in well under a second.
   - To test the fallback, click **Turn live channel off**: changes then travel through Drive.

No Google account handy? Open `http://localhost:5173` in two tabs and click **Start local demo** in both. It uses the same encryption and sync engine.

## Checking that it's still $0

- **Firebase console:** the bottom-left still shows **Spark**.
  - **Usage and billing** shows Realtime Database storage and downloads.
  - Personal use is a few percent of the free 1 GB stored and 10 GB/month downloaded.
- **Google Cloud console → Billing:** "This project has no billing account". Don't link one.
- If a free limit were ever reached, Firebase pauses the over-limit service until the limit resets; it never bills you. The app falls back to Drive-only sync (5–15 s).
