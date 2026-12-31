import { useState } from 'react';
import { BookOpen, Lock, LogOut, RefreshCw } from 'lucide-react';
import { ThemeSwitch } from '../../components/ThemeSwitch';
import type { ThemeName } from '../../theme/tokens';
import type { SyncStatus } from '../sync/engine';

interface Props {
  status: SyncStatus;
  mode: 'local' | 'google';
  theme: ThemeName;
  onTheme: (t: ThemeName) => void;
  onSyncNow: () => Promise<void>;
  onSignOut: () => void;
}

function statusText(s: SyncStatus): { text: string; on: boolean } {
  if (s.errors > 0 && s.live !== 'on') return { text: 'Sync problem · retrying', on: false };
  if (s.live === 'on') return { text: s.dirty ? 'Live · saving…' : 'Live · encrypted', on: true };
  if (s.live === 'off') return { text: 'Offline · will catch up', on: false };
  return { text: s.dirty ? 'Saving…' : 'Saved · encrypted', on: true };
}

export function TopBar({ status, mode, theme, onTheme, onSyncNow, onSignOut }: Props) {
  const [syncing, setSyncing] = useState(false);
  const st = statusText(status);
  return (
    <header className="flex min-h-14 items-center gap-x-3 border-b border-border bg-surface px-4 py-2.5 sm:gap-x-4">
      <div className="flex items-center gap-2.5">
        <span className="bg-grad flex size-7 items-center justify-center rounded-lg text-[#05060A]">
          <BookOpen size={16} aria-hidden />
        </span>
        <span className="hidden text-[15px] font-semibold sm:inline">Personal Notes</span>
        {mode === 'local' && <span className="hidden rounded-full border border-border bg-surface-2 px-2 py-0.5 text-xs text-muted sm:inline">Local demo</span>}
      </div>
      <div className="ml-auto flex items-center gap-2 sm:gap-3">
        <div role="status" aria-live="polite" title={st.text} className="flex h-8 items-center gap-2 rounded-full border border-border px-3 text-[13px] text-muted">
          <span className={`size-2 rounded-full ${st.on ? 'bg-live' : 'bg-muted'}`} aria-hidden />
          <Lock size={14} aria-hidden />
          <span className="sr-only sm:not-sr-only">{st.text}</span>
        </div>
        <button
          type="button"
          aria-label="Sync now"
          title="Sync now (F5)"
          disabled={syncing}
          onClick={async () => {
            setSyncing(true);
            await onSyncNow().finally(() => setSyncing(false));
          }}
          className="flex size-9 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-text"
        >
          <RefreshCw size={18} aria-hidden className={syncing ? 'animate-spin' : ''} />
        </button>
        <ThemeSwitch theme={theme} onChange={onTheme} />
        <button type="button" aria-label="Lock and sign out" title="Lock and sign out" onClick={onSignOut} className="flex size-9 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-text">
          <LogOut size={18} aria-hidden />
        </button>
      </div>
    </header>
  );
}
