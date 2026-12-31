import { useEffect, useRef, useState } from 'react';
import type * as Y from 'yjs';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Collaboration from '@tiptap/extension-collaboration';
import { Cloud, KeyRound, Laptop, Lock, LogIn, RefreshCw, ShieldCheck, Smartphone, Wifi, WifiOff } from 'lucide-react';
import { toBase64 } from '../crypto';
import type { SyncStatus } from '../sync/engine';
import { hasGoogleConfig } from '../../lib/googleConfig';
import {
  type GoogleAccount,
  type SpikeSession,
  createGoogleVault,
  signInWithGoogle,
  startGoogleSession,
  startLocalDemo,
  unlockGoogleVault,
} from './session';

type Step =
  | { kind: 'choose' }
  | { kind: 'busy'; label: string }
  | { kind: 'create'; account: GoogleAccount }
  | { kind: 'unlock'; account: GoogleAccount }
  | { kind: 'recovery'; account: GoogleAccount; recoveryKey: string; start: () => Promise<void> }
  | { kind: 'session'; session: SpikeSession; note?: string };

const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function SpikePage() {
  const [step, setStep] = useState<Step>({ kind: 'choose' });
  const [error, setError] = useState<string>();
  const [status, setStatus] = useState<SyncStatus>();
  const [sealed, setSealed] = useState<Uint8Array>();
  const sessionRef = useRef<SpikeSession | undefined>(undefined);

  useEffect(() => () => void sessionRef.current?.stop(), []);

  const callbacks = {
    onStatus: setStatus,
    onSealed: setSealed,
    onError: (e: unknown) => setError(errorText(e)),
  };

  async function run(label: string, fn: () => Promise<void>) {
    setError(undefined);
    setStep({ kind: 'busy', label });
    try {
      await fn();
    } catch (e) {
      setError(errorText(e));
      setStep({ kind: 'choose' });
    }
  }

  const begin = (session: SpikeSession, note?: string) => {
    sessionRef.current = session;
    setStatus({ ...session.sync.status });
    setStep({ kind: 'session', session, note });
  };

  const startLocal = () =>
    run('Unlocking the demo vault (Argon2id key derivation)…', async () => {
      const s = await startLocalDemo(callbacks);
      begin(s, `Passphrase key derived in ${s.kdfMs} ms on this device.`);
    });

  const startGoogle = () =>
    run('Waiting for Google sign-in…', async () => {
      const account = await signInWithGoogle();
      setStep(account.manifest ? { kind: 'unlock', account } : { kind: 'create', account });
    });

  return (
    <div className="min-h-full bg-bg text-text">
      <header className="flex flex-wrap items-center gap-3 border-b border-border bg-surface px-4 py-3">
        <span className="bg-grad flex size-7 items-center justify-center rounded-lg text-[#05060A]">
          <Lock size={16} aria-hidden />
        </span>
        <span className="font-semibold">Personal Notes</span>
        <span className="text-muted">· Phase 0 spike: encrypted instant sync</span>
        {step.kind === 'session' && status && <StatusPill status={status} />}
      </header>

      <main className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-8">
        {error && (
          <div role="alert" className="rounded-card border border-border bg-surface-2 px-4 py-3 text-sm">
            {error}
          </div>
        )}

        {step.kind === 'choose' && (
          <section className="grid gap-4 sm:grid-cols-2">
            <ChoiceCard
              icon={<Laptop aria-hidden />}
              title="Try it now: two tabs"
              body="Open this page in two browser tabs and type in one. Uses a local stand-in for Google Drive, with the real encryption."
              action="Start local demo"
              onClick={startLocal}
            />
            <ChoiceCard
              icon={<Smartphone aria-hidden />}
              title="Laptop ↔ phone with Google"
              body={
                hasGoogleConfig
                  ? 'Signs in with Google and syncs encrypted copies through the hidden app folder in your Drive.'
                  : 'Needs the one-time Google Cloud setup first (docs/google-cloud-setup.md), then app/.env.local.'
              }
              action="Sign in with Google"
              onClick={startGoogle}
              disabled={!hasGoogleConfig}
            />
          </section>
        )}

        {step.kind === 'busy' && <p className="text-muted">{step.label}</p>}

        {step.kind === 'create' && (
          <SecretForm
            title="Create your notes passphrase"
            hint="It encrypts everything before it leaves this device. Use at least 12 characters."
            label="Passphrase"
            minLength={12}
            button="Create vault"
            onSubmit={(pw) =>
              run('Creating your vault…', async () => {
                const v = await createGoogleVault(step.account, pw);
                const account = step.account;
                setStep({
                  kind: 'recovery',
                  account,
                  recoveryKey: v.recoveryKey,
                  start: () => run('Connecting…', async () => begin(await startGoogleSession(account, v.master, callbacks))),
                });
              })
            }
          />
        )}

        {step.kind === 'unlock' && (
          <SecretForm
            title="Unlock your notes"
            hint={`Signed in as ${step.account.email ?? 'your Google account'}. Enter your notes passphrase, or your recovery key.`}
            label="Passphrase or recovery key"
            button="Unlock"
            onSubmit={(secret) =>
              run('Unlocking…', async () => {
                const looksLikeRecovery = /^[0-9A-Za-z]{4}(-[0-9A-Za-z]{4}){7}$/.test(secret.trim());
                const master = await unlockGoogleVault(step.account, secret, looksLikeRecovery ? 'recovery' : 'passphrase');
                begin(await startGoogleSession(step.account, master, callbacks));
              })
            }
          />
        )}

        {step.kind === 'recovery' && (
          <section className="flex flex-col gap-4 rounded-dialog border border-border bg-surface p-6 shadow-soft">
            <h1 className="flex items-center gap-2 text-2xl font-semibold">
              <KeyRound aria-hidden /> Save your recovery key
            </h1>
            <p className="text-muted">If you forget your passphrase, this is the only other way in. It is shown only once.</p>
            <code className="rounded-card bg-surface-2 px-4 py-3 font-mono text-lg tracking-wider">{step.recoveryKey}</code>
            <button type="button" className="bg-btn h-11 rounded-card font-semibold" onClick={() => void step.start()}>
              I've saved it, continue
            </button>
          </section>
        )}

        {step.kind === 'session' && (
          <SessionView session={step.session} note={step.note} status={status} sealed={sealed} />
        )}
      </main>
    </div>
  );
}

function ChoiceCard(props: { icon: React.ReactNode; title: string; body: string; action: string; onClick: () => void; disabled?: boolean }) {
  return (
    <div className="flex flex-col gap-3 rounded-dialog border border-border bg-surface p-5 shadow-soft">
      <span className="text-accent">{props.icon}</span>
      <h2 className="text-lg font-semibold">{props.title}</h2>
      <p className="flex-1 text-sm text-muted">{props.body}</p>
      <button
        type="button"
        disabled={props.disabled}
        onClick={props.onClick}
        className="bg-btn flex h-11 items-center justify-center gap-2 rounded-card font-semibold disabled:opacity-40"
      >
        <LogIn size={16} aria-hidden /> {props.action}
      </button>
    </div>
  );
}

function SecretForm(props: { title: string; hint: string; label: string; button: string; minLength?: number; onSubmit: (v: string) => void }) {
  const [value, setValue] = useState('');
  const tooShort = props.minLength !== undefined && value.length < props.minLength;
  return (
    <form
      className="flex flex-col gap-4 rounded-dialog border border-border bg-surface p-6 shadow-soft"
      onSubmit={(e) => {
        e.preventDefault();
        if (!tooShort) props.onSubmit(value);
      }}
    >
      <h1 className="text-2xl font-semibold">{props.title}</h1>
      <p className="text-muted">{props.hint}</p>
      <label className="flex flex-col gap-1 text-sm font-semibold">
        {props.label}
        <input
          type="password"
          autoComplete="current-password"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="h-11 rounded-card border border-border bg-surface-2 px-3 text-base font-normal"
        />
      </label>
      <button type="submit" disabled={tooShort || !value} className="bg-btn h-11 rounded-card font-semibold disabled:opacity-40">
        {props.button}
      </button>
    </form>
  );
}

function SessionView({ session, note, status, sealed }: { session: SpikeSession; note?: string; status?: SyncStatus; sealed?: Uint8Array }) {
  const [liveOn, setLiveOn] = useState(true);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <section className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold">
          {session.mode === 'local' ? 'Type here, watch the other tab' : 'Type here, watch your other device'}
        </h1>
        <p className="text-sm text-muted">
          {session.mode === 'local'
            ? 'Open this same page in a second tab and press "Start local demo" there too.'
            : 'Open the app on your phone, sign in with the same Google account and unlock.'}{' '}
          This device is <b className="text-text">{session.deviceId}</b>. {note}
        </p>
      </section>

      <div className="rounded-dialog border border-border bg-surface p-5 shadow-ring">
        <SyncedEditor doc={session.doc} />
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy}
          className="flex h-10 items-center gap-2 rounded-card border border-border bg-surface px-3 text-sm font-medium"
          onClick={async () => {
            setBusy(true);
            try {
              await session.sync.syncNow();
            } finally {
              setBusy(false);
            }
          }}
        >
          <RefreshCw size={16} aria-hidden /> Sync now
        </button>
        {session.mode === 'local' && <button
          type="button"
          className="flex h-10 items-center gap-2 rounded-card border border-border bg-surface px-3 text-sm font-medium"
          onClick={() => {
            session.setLiveEnabled(!liveOn);
            setLiveOn(!liveOn);
          }}
        >
          {liveOn ? <WifiOff size={16} aria-hidden /> : <Wifi size={16} aria-hidden />}
          {liveOn ? 'Turn live channel off (test Drive fallback)' : 'Turn live channel back on'}
        </button>}
      </div>

      <dl className="grid gap-3 text-sm sm:grid-cols-3">
        <Stat label="Last change arrived in" value={status?.lastLatencyMs !== undefined ? `${status.lastLatencyMs} ms` : '—'} />
        <Stat
          label={session.mode === 'local' ? 'Saved to cloud copy' : 'Saved to Drive'}
          value={status?.lastSavedAt ? new Date(status.lastSavedAt).toLocaleTimeString() : status?.dirty ? 'pending…' : '—'}
        />
        <Stat label="Errors" value={String(status?.errors ?? 0)} />
      </dl>

      <section className="flex flex-col gap-2 rounded-card border border-border bg-surface-2 p-4">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <ShieldCheck size={16} aria-hidden /> What Google stores and relays (last message sent or received, {sealed?.length ?? 0} bytes)
        </h2>
        <code className="break-all font-mono text-xs text-muted">
          {sealed ? toBase64(sealed).slice(0, 240) + '…' : 'Nothing sent yet. Type something.'}
        </code>
      </section>
    </>
  );
}

function SyncedEditor({ doc }: { doc: Y.Doc }) {
  const editor = useEditor(
    {
      extensions: [StarterKit.configure({ undoRedo: false }), Collaboration.configure({ document: doc, field: 'body' })],
      editorProps: { attributes: { 'aria-label': 'Note text' } },
    },
    [doc],
  );
  return (
    <div className="pn-editor">
      <EditorContent editor={editor} />
    </div>
  );
}

function StatusPill({ status }: { status: SyncStatus }) {
  const live = status.live === 'on';
  return (
    <span className="ml-auto flex h-8 items-center gap-2 rounded-full border border-border px-3 text-sm text-muted">
      <span className={`size-2 rounded-full ${live ? 'bg-live' : 'bg-amber-400'}`} />
      {live ? <Lock size={14} aria-hidden /> : <Cloud size={14} aria-hidden />}
      {status.live === 'on' ? 'Live · encrypted' : status.live === 'off' ? 'Live off · Drive fallback' : 'Drive only'}
    </span>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-card border border-border bg-surface p-3">
      <dt className="text-muted">{label}</dt>
      <dd className="m-0 text-lg font-semibold">{value}</dd>
    </div>
  );
}
