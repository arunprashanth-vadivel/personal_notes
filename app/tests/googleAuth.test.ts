import { afterEach, describe, expect, it, vi } from 'vitest';
import { GoogleAuth, GoogleReconnectNeeded } from '../src/features/auth/googleWeb';

type Reply = { access_token?: string; expires_in?: number; error?: string } | { popupFails: true };

/** A stand-in for Google Identity Services: each token request gets the next reply. */
function fakeGoogle(replies: Reply[]) {
  const prompts: string[] = [];
  const g = globalThis as unknown as { window: unknown; google?: unknown };
  g.window = globalThis;
  g.google = {
    accounts: {
      oauth2: {
        initTokenClient: (cfg: { callback: (r: unknown) => void; error_callback?: (e: { type: string }) => void }) => ({
          requestAccessToken: (o?: { prompt?: string }) => {
            prompts.push(o?.prompt ?? '');
            const r = replies.shift() ?? { error: 'no reply' };
            queueMicrotask(() => ('popupFails' in r ? cfg.error_callback?.({ type: 'popup_failed_to_open' }) : cfg.callback(r)));
          },
        }),
      },
    },
  };
  vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ email: 'owner@example.com' }), { status: 200 }));
  return prompts;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  delete (globalThis as { google?: unknown }).google;
});

describe('Google sign-in without Firebase', () => {
  it('reuses the token until it is close to expiring, then asks for a new one quietly', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const prompts = fakeGoogle([
      { access_token: 'first', expires_in: 3600 },
      { access_token: 'second', expires_in: 3600 },
    ]);
    const auth = new GoogleAuth('client-id');
    await auth.signIn();
    expect(auth.email).toBe('owner@example.com');
    expect(await auth.getToken()).toBe('first');
    expect(await auth.getToken()).toBe('first');
    vi.setSystemTime(Date.now() + 59 * 60_000); // within 2 minutes of expiry
    expect(await auth.getToken()).toBe('second');
    expect(prompts[1]).toBe(''); // the renewal asks for no account picker
  });

  it('asks for a Reconnect click when Google cannot renew the token by itself', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    fakeGoogle([{ access_token: 'first', expires_in: 3600 }, { popupFails: true }]);
    const auth = new GoogleAuth('client-id');
    const seen: boolean[] = [];
    auth.onReconnectNeeded((n) => seen.push(n));
    await auth.signIn();
    vi.setSystemTime(Date.now() + 61 * 60_000);
    await expect(auth.getToken()).rejects.toBeInstanceOf(GoogleReconnectNeeded);
    expect(seen).toEqual([false, true]);
  });

  it('only one token request runs at a time', async () => {
    const prompts = fakeGoogle([{ access_token: 'only', expires_in: 3600 }]);
    const auth = new GoogleAuth('client-id');
    const [a, b] = await Promise.all([auth.getToken(), auth.getToken()]);
    expect([a, b]).toEqual(['only', 'only']);
    expect(prompts).toHaveLength(1);
  });
});
