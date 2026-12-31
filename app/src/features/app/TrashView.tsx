import { useState } from 'react';
import { ChevronLeft, RotateCcw, Trash2 } from 'lucide-react';
import type { AppSession } from '../session/session';
import type { TrashItem } from '../notebooks/workspace';
import { relativeTime } from './format';

function describe(t: TrashItem): { name: string; where: string } {
  if (t.kind === 'notebook') return { name: t.item.name, where: 'Notebook' };
  if (t.kind === 'section') return { name: t.item.name, where: `Section in ${t.notebook.name}` };
  return { name: t.item.title || 'Untitled page', where: `${t.notebook.name} › ${t.section.name}` };
}

export function TrashView({ session, items, onBack }: { session: AppSession; items: TrashItem[]; onBack?: () => void }) {
  const [confirming, setConfirming] = useState<string>();
  const [busy, setBusy] = useState(false);

  return (
    <section aria-label="Trash" className="h-full overflow-y-auto">
      <div className="mx-auto flex max-w-[820px] flex-col gap-5 px-6 py-8 sm:px-10">
        {onBack && (
          <button type="button" onClick={onBack} className="-ml-2 flex h-9 items-center gap-1 self-start rounded-md px-2 text-sm text-muted hover:bg-surface-2 hover:text-text">
            <ChevronLeft size={18} aria-hidden />
            Notebooks
          </button>
        )}
        <div>
          <h1 className="text-[32px] leading-10 font-semibold">Trash</h1>
          <p className="mt-1 text-muted">Deleted notebooks, sections and pages stay here, on every device, until you delete them for good.</p>
        </div>
        {items.length === 0 ? (
          <div className="rounded-dialog border border-border bg-surface px-6 py-14 text-center shadow-soft">
            <h2 className="text-lg font-semibold">Trash is empty</h2>
            <p className="mt-1 text-muted">Nothing waiting to be deleted.</p>
          </div>
        ) : (
          <ul className="overflow-hidden rounded-dialog border border-border bg-surface shadow-soft">
            {items.map((t) => {
              const d = describe(t);
              const key = `${t.kind}:${t.item.id}`;
              return (
                <li key={key} className="flex flex-wrap items-center gap-3 border-t border-border px-5 py-3.5 first:border-t-0">
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{d.name}</div>
                    <div className="truncate text-sm text-muted">
                      {d.where} · deleted {relativeTime(t.item.deletedAt ?? 0)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => session.workspace.restore(t.kind, t.item.id)}
                    className="flex h-8 items-center gap-1.5 rounded-lg border border-border bg-surface px-3 text-sm font-medium hover:bg-surface-2"
                  >
                    <RotateCcw size={14} aria-hidden />
                    Restore
                  </button>
                  {confirming === key ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        await session.purge(t.kind, t.item.id).finally(() => setBusy(false));
                        setConfirming(undefined);
                      }}
                      className="flex h-8 items-center gap-1.5 rounded-lg border border-border px-3 text-sm font-semibold text-[color:var(--pn-ink)] hover:bg-surface-2"
                    >
                      Confirm: delete forever
                    </button>
                  ) : (
                    <button
                      type="button"
                      aria-label={`Delete ${d.name} forever`}
                      onClick={() => setConfirming(key)}
                      className="flex size-8 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-text"
                    >
                      <Trash2 size={16} aria-hidden />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
