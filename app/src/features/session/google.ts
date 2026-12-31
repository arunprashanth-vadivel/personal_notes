import { type Bytes, Keyring } from '../crypto';
import type { GoogleAccount } from '../auth/googleWeb';
import { AppSession, deviceIdFrom } from './session';

/**
 * Starts the real laptop ↔ phone session after Google sign-in and unlock. Drive-only
 * (PLAN.md §9): no live channel, so this device saves ~2 s after an edit and checks Drive
 * for the other devices' changes every 5 s. Typical delay between devices: a few seconds.
 */
export async function startGoogleSession(account: GoogleAccount, master: Bytes): Promise<AppSession> {
  const session = new AppSession({
    mode: 'google',
    deviceId: deviceIdFrom(localStorage, 'dev'),
    keyring: await Keyring.fromMaster(master, account.manifest!.keyId),
    cloud: account.cloud,
    googleAuth: account.auth,
    email: account.email,
    saveDelayMs: 2_000,
    pollMs: 5_000,
  });
  await session.start();
  return session;
}
