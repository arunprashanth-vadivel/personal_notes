import { type Bytes, DEFAULT_KDF, type Manifest, createVault, fromUtf8, unlockWithPassphrase, unlockWithRecoveryKey, utf8 } from '../crypto';
import { GoogleDriveStore } from '../sync/cloud/googleDrive';
import type { CloudStore } from '../sync/cloud/types';
import { registerPlugin } from '@capacitor/core';
import { googleWebClientId, isNativeApp } from '../../lib/googleConfig';

/** The Android app's native sign-in (android/…/GoogleDriveAuthPlugin.java). */
interface GoogleDriveAuthPlugin {
  authorize(o: { interactive: boolean }): Promise<{ accessToken: string }>;
}
const nativeAuth = registerPlugin<GoogleDriveAuthPlugin>('GoogleDriveAuth');
/** Google's tokens last an hour; the native side doesn't report the exact time, so assume 50 minutes. */
const NATIVE_TOKEN_MS = 50 * 60_000;

/**
 * Google sign-in with no Firebase (PLAN.md §7, Drive-only): Google Identity Services in a
 * browser, native Google Play services sign-in in the Android app.
 *
 * Google Identity Services gives the app a short-lived (1 hour) access token for exactly
 * these scopes: who you are (to show your email) and the hidden Drive app folder
 * (`drive.appdata`). The app never sees your Google password and can't see your other files.
 * Nothing is stored except your email address, used as a hint when asking for a new token.
 */

const GIS_SRC = 'https://accounts.google.com/gsi/client';
const SCOPES = ['openid', 'email', 'profile', 'https://www.googleapis.com/auth/drive.appdata'].join(' ');
const MANIFEST_NAME = 'manifest';
const HINT_KEY = 'pn-google-hint';
/** Ask for a new token this long before the current one expires. */
const EARLY_MS = 2 * 60_000;

interface TokenResponse {
  access_token?: string;
  expires_in?: number | string;
  error?: string;
  error_description?: string;
}
interface TokenClient {
  requestAccessToken(overrides?: { prompt?: string; login_hint?: string }): void;
}
interface GoogleOAuth2 {
  initTokenClient(config: {
    client_id: string;
    scope: string;
    callback: (r: TokenResponse) => void;
    error_callback?: (e: { type?: string; message?: string }) => void;
    login_hint?: string;
  }): TokenClient;
}
declare global {
  interface Window {
    google?: { accounts?: { oauth2?: GoogleOAuth2 } };
  }
}

/** Thrown when Google needs you to click "Reconnect" (a browser only opens Google's window after a click). */
export class GoogleReconnectNeeded extends Error {
  constructor(message = 'Google sign-in needs to be renewed. Click Reconnect to continue syncing.') {
    super(message);
    this.name = 'GoogleReconnectNeeded';
  }
}

let gisLoading: Promise<GoogleOAuth2> | undefined;

function loadGis(): Promise<GoogleOAuth2> {
  const ready = window.google?.accounts?.oauth2;
  if (ready) return Promise.resolve(ready);
  gisLoading ??= new Promise<GoogleOAuth2>((resolve, reject) => {
    const ready = () => {
      const o = window.google?.accounts?.oauth2;
      if (o) resolve(o);
      else reject(new Error('Google sign-in did not load.'));
    };
    if (window.google?.accounts?.oauth2) return ready();
    const s = document.createElement('script');
    s.src = GIS_SRC;
    s.async = true;
    s.onload = ready;
    s.onerror = () => {
      gisLoading = undefined;
      reject(new Error("Couldn't reach Google sign-in. Check your internet connection."));
    };
    document.head.appendChild(s);
  });
  return gisLoading;
}

function readHint(): string | undefined {
  try {
    return localStorage.getItem(HINT_KEY) ?? undefined;
  } catch {
    return undefined;
  }
}

function saveHint(email: string | null) {
  try {
    if (email) localStorage.setItem(HINT_KEY, email);
  } catch {
    /* storage unavailable */
  }
}

/** Keeps a valid Drive access token, asking Google for a new one when it runs out. */
export class GoogleAuth {
  private token?: string;
  private expiresAt = 0;
  private pending?: Promise<string>;
  email: string | null = readHint() ?? null;
  private reconnectCbs = new Set<(needed: boolean) => void>();

  constructor(private readonly clientId: string) {}

  private request(prompt: '' | 'consent' | 'select_account', interactive = true): Promise<string> {
    if (isNativeApp) {
      this.pending ??= nativeAuth
        .authorize({ interactive })
        .then(
          ({ accessToken }) => {
            this.token = accessToken;
            this.expiresAt = Date.now() + NATIVE_TOKEN_MS;
            return accessToken;
          },
          (e: { code?: string; message?: string }) => {
            throw e?.code === 'RECONNECT' || e?.code === 'CANCELLED'
              ? new GoogleReconnectNeeded(e.code === 'CANCELLED' ? 'Google sign-in was cancelled.' : undefined)
              : new Error(e?.message || 'Google sign-in failed.');
          },
        )
        .finally(() => {
          this.pending = undefined;
        });
      return this.pending;
    }
    this.pending ??= loadGis()
      .then(
        (oauth2) =>
          new Promise<string>((resolve, reject) => {
            const client = oauth2.initTokenClient({
              client_id: this.clientId,
              scope: SCOPES,
              login_hint: this.email ?? undefined,
              callback: (r) => {
                if (!r.access_token) {
                  reject(new Error(r.error_description || r.error || 'Google did not give access.'));
                  return;
                }
                this.token = r.access_token;
                this.expiresAt = Date.now() + Number(r.expires_in ?? 3600) * 1000;
                resolve(r.access_token);
              },
              error_callback: (e) =>
                reject(
                  e.type === 'popup_failed_to_open' || e.type === 'popup_closed'
                    ? new GoogleReconnectNeeded(e.type === 'popup_closed' ? 'The Google window was closed before signing in finished.' : undefined)
                    : new Error(e.message || 'Google sign-in failed.'),
                ),
            });
            client.requestAccessToken({ prompt, login_hint: this.email ?? undefined });
          }),
      )
      .finally(() => {
        this.pending = undefined;
      });
    return this.pending;
  }

  /** First sign-in or "Reconnect": must run from a click. */
  async signIn(chooseAccount = false): Promise<void> {
    await this.request(chooseAccount || !this.email ? 'select_account' : '');
    this.email = await this.fetchEmail().catch(() => this.email);
    saveHint(this.email);
    this.reconnectCbs.forEach((cb) => cb(false));
  }

  /** A current token. Renews it quietly if possible; otherwise asks for a Reconnect click. */
  getToken = async (): Promise<string> => {
    if (this.token && Date.now() < this.expiresAt - EARLY_MS) return this.token;
    try {
      // quiet renewal: on Android this never shows Google's screen
      return await this.request('', false);
    } catch (e) {
      this.reconnectCbs.forEach((cb) => cb(true));
      throw e instanceof GoogleReconnectNeeded ? e : new GoogleReconnectNeeded();
    }
  };

  onReconnectNeeded(cb: (needed: boolean) => void): () => void {
    this.reconnectCbs.add(cb);
    return () => this.reconnectCbs.delete(cb);
  }

  private async fetchEmail(): Promise<string | null> {
    const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: `Bearer ${this.token}` } });
    if (!res.ok) return null;
    const body = (await res.json()) as { email?: string };
    return body.email ?? null;
  }
}

// ── account + vault ───────────────────────────────────────────────────────────────────

export interface GoogleAccount {
  email: string | null;
  auth: GoogleAuth;
  cloud: CloudStore;
  manifest: Manifest | null;
}

async function readManifest(cloud: CloudStore): Promise<Manifest | null> {
  const f = (await cloud.list(MANIFEST_NAME)).find((x) => x.name === MANIFEST_NAME);
  return f ? (JSON.parse(fromUtf8.decode(await cloud.read(f))) as Manifest) : null;
}

/** Signs in (from a click) and checks whether this Google account already has a notes vault. */
export async function signInWithGoogle(chooseAccount = false): Promise<GoogleAccount> {
  if (!isNativeApp && !googleWebClientId) throw new Error('Google sign-in is not set up yet: add VITE_GOOGLE_WEB_CLIENT_ID to app/.env.local.');
  const auth = new GoogleAuth(googleWebClientId ?? 'native');
  await auth.signIn(chooseAccount);
  const cloud = new GoogleDriveStore(auth.getToken);
  return { email: auth.email, auth, cloud, manifest: await readManifest(cloud) };
}

export async function createGoogleVault(account: GoogleAccount, passphrase: string): Promise<{ recoveryKey: string; master: Bytes; manifest: Manifest }> {
  // Another device may have created the vault since sign-in: never replace an existing one.
  const existing = await readManifest(account.cloud);
  if (existing) {
    account.manifest = existing;
    throw new Error('This Google account already has notes. Unlock them with your passphrase instead.');
  }
  const v = await createVault(passphrase, DEFAULT_KDF);
  await account.cloud.write(MANIFEST_NAME, utf8.encode(JSON.stringify(v.manifest)));
  account.manifest = v.manifest;
  return v;
}

export async function unlockGoogleVault(account: GoogleAccount, secret: string, kind: 'passphrase' | 'recovery'): Promise<Bytes> {
  if (!account.manifest) throw new Error('No notes found in this Google account yet.');
  return kind === 'passphrase' ? unlockWithPassphrase(account.manifest, secret) : unlockWithRecoveryKey(account.manifest, secret);
}
