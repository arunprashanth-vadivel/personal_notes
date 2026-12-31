import { useState } from 'react';
import { BookOpen, Laptop, Smartphone } from 'lucide-react';
import { hasGoogleConfig } from '../../lib/googleConfig';
import type { GoogleAccount } from '../auth/googleWeb';
import { type AppSession, startLocalSession } from '../session/session';
import type { Bytes } from '../crypto';

type Step =
  | { kind: 'choose' }
  | { kind: 'busy'; label: string }
  | { kind: 'create'; account: GoogleAccount }
  | { kind: 'unlock'; account: GoogleAccount }
  | { kind: 'recovery'; account: GoogleAccount; recoveryKey: string; master: Bytes };

// Google sign-in code is loaded only when it is used.
const google = () => import('../auth/googleWeb');
const googleSession = () => import('../session/google');

const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));
const RECOVERY_KEY = /^[0-9A-Za-z]{4}(-[0-9A-Za-z]{4}){7}$/;

/** Sign in and unlock (PLAN.md §12.3 screens 1–3). Ends with a started session. */
export function StartScreen({ onStarted }: { onStarted: (s: AppSession) => void }) {
  const [step, setStep] = useState<Step>({ kind: 'choose' });
  const [error, setError] = useState<string>();

  async function run(label: string, fn: () => Promise<void>, back: Step = { kind: 'choose' }) {
    setError(undefined);
    setStep({ kind: 'busy', label });
    try {
      await fn();
    } catch (e) {
      setError(errorText(e));
      setStep(back);
    }
  }

  return (
    <div className="flex min-h-full items-center justify-center bg-bg px-6 py-12 text-text">
      <div className="flex w-full max-w-[460px] flex-col items-center gap-6 text-center">
        <span className="bg-grad flex size-16 items-center justify-center rounded-[20px] text-[#05060A] shadow-soft">
          <BookOpen size={30} aria-hidden />
        </span>
        <div>
          <h1 className="text-[32px] leading-10 font-semibold">Personal Notes</h1>
          <p className="mt-2 text-muted">Write on your laptop, see it on your phone a moment later. Encrypted on your device, synced through your own Google account.</p>
        </div>

        {error && (
          <div role="alert" className="w-full rounded-card border border-border bg-surface-2 px-4 py-3 text-left text-sm">
            {error}
          </div>
        )}

        {step.kind === 'choose' && (
          <div className="flex w-full flex-col gap-3 text-left">
            <button
              type="button"
              onClick={() => run('Unlocking the demo notebook…', async () => onStarted(await startLocalSession()))}
              className="flex items-start gap-3 rounded-dialog border border-border bg-surface p-4 text-left shadow-soft hover:bg-surface-2"
            >
              <Laptop className="mt-0.5 shrink-0 text-accent" aria-hidden />
              <span>
                <span className="block font-semibold">Start local demo</span>
                <span className="block text-sm text-muted">Try it now, no setup. Open a second tab to see two devices sync.</span>
              </span>
            </button>
            <button
              type="button"
              disabled={!hasGoogleConfig}
              onClick={() =>
                run('Waiting for Google sign-in…', async () => {
                  const account = await (await google()).signInWithGoogle();
                  setStep(account.manifest ? { kind: 'unlock', account } : { kind: 'create', account });
                })
              }
              className="flex items-start gap-3 rounded-dialog border border-border bg-surface p-4 text-left shadow-soft hover:bg-surface-2 disabled:opacity-60 disabled:hover:bg-surface"
            >
              <Smartphone className="mt-0.5 shrink-0 text-accent" aria-hidden />
              <span>
                <span className="block font-semibold">Continue with Google</span>
                <span className="block text-sm text-muted">
                  {hasGoogleConfig ? 'Sync your laptop and phone through your own Google Drive.' : 'Available after the one-time Google setup (docs/google-cloud-setup.md).'}
                </span>
              </span>
            </button>
          </div>
        )}

        {step.kind === 'busy' && (
          <p role="status" className="text-muted">
            {step.label}
          </p>
        )}

        {step.kind === 'create' && (
          <SecretForm
            key="create"
            title="Create your notes passphrase"
            hint="It encrypts everything before it leaves this device. Use at least 12 characters. Nobody, including Google, can reset it for you."
            label="Passphrase"
            confirm
            button="Create"
            onSubmit={(pw) =>
              run(
                'Creating your encrypted notebook…',
                async () => {
                  const v = await (await google()).createGoogleVault(step.account, pw);
                  setStep({ kind: 'recovery', account: step.account, recoveryKey: v.recoveryKey, master: v.master });
                },
                step,
              )
            }
          />
        )}

        {step.kind === 'recovery' && <RecoveryKey recoveryKey={step.recoveryKey} onDone={() => run('Connecting…', async () => onStarted(await (await googleSession()).startGoogleSession(step.account, step.master)))} />}

        {step.kind === 'unlock' && (
          <SecretForm
            key="unlock"
            title="Welcome back"
            hint={`Signed in as ${step.account.email ?? 'your Google account'}. Enter your notes passphrase, or your recovery key.`}
            label="Passphrase or recovery key"
            button="Unlock notes"
            onSubmit={(secret) =>
              run(
                'Unlocking…',
                async () => {
                  const master = await (await google()).unlockGoogleVault(step.account, secret, RECOVERY_KEY.test(secret.trim()) ? 'recovery' : 'passphrase');
                  onStarted(await (await googleSession()).startGoogleSession(step.account, master));
                },
                step,
              )
            }
          />
        )}

        <p className="text-xs text-muted">Only a hidden app folder in your Drive is used. Google stores your notes but can't read them.</p>
      </div>
    </div>
  );
}

function SecretForm(p: { title: string; hint: string; label: string; button: string; confirm?: boolean; onSubmit: (secret: string) => void }) {
  const [value, setValue] = useState('');
  const [again, setAgain] = useState('');
  const tooShort = p.confirm && value.length < 12;
  const mismatch = p.confirm && again !== value;
  return (
    <form
      className="flex w-full flex-col gap-3 rounded-dialog border border-border bg-surface p-5 text-left shadow-soft"
      onSubmit={(e) => {
        e.preventDefault();
        if (!value || tooShort || mismatch) return;
        p.onSubmit(value);
      }}
    >
      <h2 className="text-lg font-semibold">{p.title}</h2>
      <p className="text-sm text-muted">{p.hint}</p>
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        {p.label}
        <input type="password" autoComplete={p.confirm ? 'new-password' : 'current-password'} value={value} onChange={(e) => setValue(e.target.value)} className="h-11 rounded-input border border-border bg-surface px-3 text-base outline-none focus:shadow-ring" />
      </label>
      {p.confirm && (
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Type it again
          <input type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} className="h-11 rounded-input border border-border bg-surface px-3 text-base outline-none focus:shadow-ring" />
        </label>
      )}
      {p.confirm && value && tooShort && <p className="text-sm text-muted">{12 - value.length} more characters needed.</p>}
      {p.confirm && !tooShort && again && mismatch && <p className="text-sm text-muted">The two passphrases don't match yet.</p>}
      <button type="submit" disabled={!value || tooShort || mismatch} className="bg-btn h-11 rounded-card font-semibold disabled:opacity-50">
        {p.button}
      </button>
    </form>
  );
}

function RecoveryKey({ recoveryKey, onDone }: { recoveryKey: string; onDone: () => void }) {
  const [saved, setSaved] = useState(false);
  return (
    <div className="flex w-full flex-col gap-3 rounded-dialog border border-border bg-surface p-5 text-left shadow-soft">
      <h2 className="text-lg font-semibold">Save your recovery key</h2>
      <p className="text-sm text-muted">If you ever forget your passphrase, this key is the only other way into your notes. Write it down or keep it in a password manager.</p>
      <code className="rounded-card bg-surface-2 px-3 py-3 text-center font-mono text-[15px] font-semibold tracking-wide break-all select-all">{recoveryKey}</code>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} className="size-4 accent-[var(--pn-accent)]" />
        I've saved my recovery key somewhere safe
      </label>
      <button type="button" disabled={!saved} onClick={onDone} className="bg-btn h-11 rounded-card font-semibold disabled:opacity-50">
        Open my notes
      </button>
    </div>
  );
}
