import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ThemeName } from '../../theme/tokens';
import type { AppSession } from '../session/session';
import type { SyncStatus } from '../sync/engine';
import { useWorkspace } from '../notebooks/useWorkspace';
import { Sidebar } from './Sidebar';
import { PageList } from './PageList';
import { PageView } from './PageView';
import { TrashView } from './TrashView';
import { TopBar } from './TopBar';
import { type Selection, loadSelection, resolveSelection, saveSelection } from './selection';

function useIsPhone(): boolean {
  const query = '(max-width: 767px)';
  const [phone, setPhone] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setPhone(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return phone;
}

type PhonePane = 'nav' | 'pages' | 'page';

/**
 * The main screen (PLAN.md §12.1): notebooks and sections, the page list, and the open
 * page. On a phone-sized screen the three panes become three steps with back buttons (§12.2).
 */
export function AppShell({ session, theme, onTheme, onSignOut }: { session: AppSession; theme: ThemeName; onTheme: (t: ThemeName) => void; onSignOut: () => void }) {
  const snap = useWorkspace(session.workspace);
  const [raw, setRaw] = useState<Selection>(loadSelection);
  const [trashOpen, setTrashOpen] = useState(false);
  const [status, setStatus] = useState<SyncStatus>(session.status);
  const [error, setError] = useState<string>();
  const isPhone = useIsPhone();
  const [pane, setPane] = useState<PhonePane>('pages');
  /** the page just made with New page: its title gets the cursor once it is on screen */
  const [justCreated, setJustCreated] = useState<string>();

  useEffect(() => session.onStatus(setStatus), [session]);
  const [reconnect, setReconnect] = useState(false);
  useEffect(
    () =>
      session.onError((e) => {
        // a lapsed Google sign-in has its own banner with a Reconnect button
        if (e instanceof Error && e.name === 'GoogleReconnectNeeded') return;
        setError(e instanceof Error ? e.message : String(e));
      }),
    [session],
  );
  useEffect(() => session.googleAuth?.onReconnectNeeded(setReconnect), [session]);
  const doReconnect = async () => {
    try {
      await session.googleAuth?.signIn();
      setReconnect(false);
      await session.syncNow();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const sel = useMemo(() => resolveSelection(raw, snap), [raw, snap]);
  const select = useCallback((s: Partial<Selection>) => {
    setTrashOpen(false);
    setRaw((prev) => {
      const next = { ...prev, ...s };
      saveSelection(next);
      return next;
    });
  }, []);

  const notebook = snap.notebooks.find((n) => n.id === sel.notebookId);
  const section = sel.notebookId ? snap.sections[sel.notebookId]?.find((s) => s.id === sel.sectionId) : undefined;
  const pages = (sel.sectionId && snap.pages[sel.sectionId]) || [];
  const page = pages.find((p) => p.id === sel.pageId);

  const newPage = useCallback(async () => {
    if (!sel.sectionId) return;
    const pageId = await session.createPage(sel.sectionId);
    setJustCreated(pageId);
    select({ pageId });
    setPane('page');
  }, [session, sel.sectionId, select]);

  const syncNow = useCallback(() => session.syncNow().catch((e: unknown) => setError(e instanceof Error ? e.message : String(e))), [session]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        void newPage();
      }
      if (e.key === 'F5') {
        e.preventDefault();
        void syncNow();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [newPage, syncNow]);

  const sidebar = (
    <Sidebar
      session={session}
      snap={snap}
      sel={sel}
      trashOpen={trashOpen}
      onSelect={(s, opts) => {
        select(s);
        if (!opts?.stay) setPane('pages');
      }}
      onOpenTrash={() => {
        setTrashOpen(true);
        setPane('page');
      }}
    />
  );
  const list = (
    <PageList
      session={session}
      notebook={notebook}
      section={section}
      pages={pages}
      pageId={sel.pageId}
      onOpen={(pageId) => {
        select({ pageId });
        setPane('page');
      }}
      onNewPage={() => void newPage()}
      onBack={isPhone ? () => setPane('nav') : undefined}
    />
  );
  const main = trashOpen ? (
    <TrashView session={session} items={snap.trash} onBack={isPhone ? () => setPane('nav') : undefined} />
  ) : page ? (
    <PageView session={session} page={page} focusTitle={page.id === justCreated} onBack={isPhone ? () => setPane('pages') : undefined} />
  ) : (
    <div className="dot-grid flex h-full items-center justify-center p-8 text-center text-muted">
      {section ? 'No page open. Make one with New page.' : 'Make a notebook to get started.'}
    </div>
  );

  return (
    <div className="flex h-full flex-col bg-bg text-text">
      <TopBar status={status} mode={session.mode} theme={theme} onTheme={onTheme} onSyncNow={syncNow} onSignOut={onSignOut} />
      {reconnect && (
        <div role="alert" className="flex flex-wrap items-center gap-3 border-b border-border bg-accent-soft px-4 py-2 text-sm">
          <span className="flex-1">Your Google sign-in needs renewing. Your notes are safe on this device and will sync once you reconnect.</span>
          <button type="button" onClick={() => void doReconnect()} className="bg-btn h-8 rounded-lg px-3 font-semibold">
            Reconnect Google
          </button>
        </div>
      )}
      {error && (
        <div role="alert" className="flex items-center gap-3 border-b border-border bg-surface-2 px-4 py-2 text-sm">
          <span className="flex-1">{error}</span>
          <button type="button" onClick={() => setError(undefined)} className="rounded-md px-2 py-1 text-muted hover:text-text">
            Dismiss
          </button>
        </div>
      )}
      {isPhone ? (
        <div className="min-h-0 flex-1">{pane === 'nav' ? sidebar : pane === 'pages' ? list : main}</div>
      ) : (
        <div className="grid min-h-0 flex-1 grid-cols-[248px_288px_minmax(0,1fr)]">
          {sidebar}
          {list}
          <main className="min-h-0">{main}</main>
        </div>
      )}
    </div>
  );
}
