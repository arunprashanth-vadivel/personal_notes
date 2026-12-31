import { ChevronLeft, FilePlus2 } from 'lucide-react';
import { RowMenu } from '../../components/RowMenu';
import type { AppSession } from '../session/session';
import type { Notebook, Page, Section } from '../notebooks/workspace';
import { relativeTime } from './format';

interface Props {
  session: AppSession;
  notebook?: Notebook;
  section?: Section;
  pages: Page[];
  pageId?: string;
  onOpen: (pageId: string) => void;
  onNewPage: () => void;
  /** phone layout: back to the notebook list */
  onBack?: () => void;
}

export function PageList({ session, notebook, section, pages, pageId, onOpen, onNewPage, onBack }: Props) {
  const ws = session.workspace;
  return (
    <section aria-label="Pages" className="flex h-full flex-col border-r border-border bg-surface">
      <div className="flex items-center gap-1 border-b border-border px-3 py-3">
        {onBack && (
          <button type="button" aria-label="Back to notebooks" onClick={onBack} className="flex size-9 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-text">
            <ChevronLeft size={18} aria-hidden />
          </button>
        )}
        <div className="min-w-0 flex-1 px-1">
          <div className="truncate text-xs font-semibold tracking-[0.06em] text-muted uppercase">{notebook?.name ?? 'No notebook'}</div>
          <h2 className="truncate text-base font-semibold">{section?.name ?? 'No section'}</h2>
        </div>
      </div>
      <div className="p-3 pb-1">
        <button
          type="button"
          onClick={onNewPage}
          disabled={!section}
          title="New page (Ctrl+N)"
          className="bg-btn flex h-9 w-full items-center justify-center gap-2 rounded-card text-sm font-semibold disabled:opacity-50"
        >
          <FilePlus2 size={16} aria-hidden />
          New page
        </button>
      </div>
      <ul className="flex flex-1 flex-col gap-0.5 overflow-y-auto p-3 pt-2" aria-label={`Pages in ${section?.name ?? 'section'}`}>
        {section && pages.length === 0 && <li className="px-2 py-6 text-center text-sm text-muted">No pages here yet.</li>}
        {pages.map((p, i) => {
          const active = p.id === pageId;
          return (
            <li key={p.id} className={`group flex items-center gap-1 rounded-lg pr-1 ${active ? 'bg-accent-soft text-accent' : 'hover:bg-surface-2'}`}>
              <button
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => onOpen(p.id)}
                className="flex min-w-0 flex-1 flex-col items-start px-3 py-2 text-left"
              >
                <span className={`w-full truncate text-sm ${active ? 'font-semibold' : 'font-medium'} ${p.title ? '' : 'italic opacity-70'}`}>{p.title || 'Untitled page'}</span>
                <span className="text-xs text-muted">{relativeTime(p.updatedAt)}</span>
              </button>
              <RowMenu
                label={`${p.title || 'Untitled page'} options`}
                actions={[
                  { label: 'Move up', disabled: i === 0, onSelect: () => ws.moveBy('page', p.id, -1) },
                  { label: 'Move down', disabled: i === pages.length - 1, onSelect: () => ws.moveBy('page', p.id, +1) },
                  { label: 'Delete page', danger: true, onSelect: () => ws.delete('page', p.id) },
                ]}
              />
            </li>
          );
        })}
      </ul>
    </section>
  );
}
