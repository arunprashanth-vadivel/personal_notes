import { useEffect, useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import type { AppSession, OpenPage } from '../session/session';
import type { Page } from '../notebooks/workspace';
import { PageEditor } from '../editor/PageEditor';
import { longDate, relativeTime } from './format';

interface Props {
  session: AppSession;
  page: Page;
  /** put the cursor in the title (for a page just made with New page) */
  focusTitle?: boolean;
  onBack?: () => void;
}

/** One open page: its title (kept in the workspace) and its text (in the page's own document). */
export function PageView({ session, page, focusTitle, onBack }: Props) {
  const [open, setOpen] = useState<OpenPage>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    let alive = true;
    setOpen(undefined);
    setError(undefined);
    session.openPage(page.id).then(
      (p) => alive && setOpen(p),
      (e: unknown) => alive && setError(e instanceof Error ? e.message : String(e)),
    );
    return () => {
      alive = false;
    };
  }, [session, page.id]);

  return (
    <article aria-label="Page" className="dot-grid h-full overflow-y-auto">
      <div className="mx-auto flex max-w-[820px] flex-col gap-4 px-6 py-8 sm:px-10">
        {onBack && (
          <button type="button" onClick={onBack} className="-ml-2 flex h-9 items-center gap-1 self-start rounded-md px-2 text-sm text-muted hover:bg-surface-2 hover:text-text">
            <ChevronLeft size={18} aria-hidden />
            Pages
          </button>
        )}
        <TitleInput key={`title-${page.id}`} value={page.title} autoFocus={focusTitle} onChange={(t) => session.workspace.rename('page', page.id, t)} />
        <p className="-mt-2 text-sm text-muted">
          {longDate(page.createdAt)} · edited {relativeTime(page.updatedAt)}
        </p>
        {error && (
          <p role="alert" className="rounded-card border border-border bg-surface-2 px-4 py-3 text-sm">
            Couldn't open this page: {error}
          </p>
        )}
        {open && open.pageId === page.id ? (
          <PageEditor key={`editor-${open.pageId}`} doc={open.doc} />
        ) : (
          !error && <p className="text-muted">Opening…</p>
        )}
      </div>
    </article>
  );
}

/**
 * The page title. Typing updates the workspace as you go, so the page list and the other
 * device follow along; a title changed on the other device shows here unless you're typing.
 */
function TitleInput({ value, autoFocus, onChange }: { value: string; autoFocus?: boolean; onChange: (t: string) => void }) {
  const [text, setText] = useState(value);
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!focused) setText(value);
  }, [value, focused]);
  return (
    <input
      aria-label="Page title"
      autoFocus={autoFocus}
      placeholder="Untitled page"
      value={text}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onChange={(e) => {
        setText(e.target.value);
        onChange(e.target.value);
      }}
      className="w-full bg-transparent text-[32px] leading-10 font-semibold tracking-[-0.01em] text-text outline-none placeholder:text-muted placeholder:opacity-60"
    />
  );
}
