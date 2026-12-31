import { useState } from 'react';
import { ChevronDown, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { InlineRename } from '../../components/InlineRename';
import { RowMenu } from '../../components/RowMenu';
import type { AppSession } from '../session/session';
import type { WorkspaceSnapshot } from '../notebooks/workspace';
import type { Selection } from './selection';

interface Props {
  session: AppSession;
  snap: WorkspaceSnapshot;
  sel: Selection;
  /** `stay`: keep the notebook list on screen (phone layout), e.g. while naming a new notebook */
  onSelect: (s: Partial<Selection>, opts?: { stay?: boolean }) => void;
  onOpenTrash: () => void;
  trashOpen: boolean;
}

type Renaming = { kind: 'notebook' | 'section'; id: string } | null;

export function Sidebar({ session, snap, sel, onSelect, onOpenTrash, trashOpen }: Props) {
  const ws = session.workspace;
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [renaming, setRenaming] = useState<Renaming>(null);

  const newNotebook = () => {
    const { notebookId, sectionId } = ws.createNotebook('New notebook');
    onSelect({ notebookId, sectionId, pageId: undefined }, { stay: true });
    setRenaming({ kind: 'notebook', id: notebookId });
  };

  const newSection = (notebookId: string) => {
    const sectionId = ws.createSection(notebookId, 'New section');
    setCollapsed((c) => ({ ...c, [notebookId]: false }));
    onSelect({ notebookId, sectionId, pageId: undefined }, { stay: true });
    setRenaming({ kind: 'section', id: sectionId });
  };

  const finishRename = (name: string | null) => {
    if (renaming && name) ws.rename(renaming.kind, renaming.id, name);
    setRenaming(null);
  };

  return (
    <nav aria-label="Notebooks" className="flex h-full flex-col gap-0.5 overflow-y-auto border-r border-border bg-sidebar p-3 backdrop-blur-xl">
      <div className="flex items-center justify-between px-2.5 pt-1 pb-1.5">
        <h2 className="text-xs font-semibold tracking-[0.06em] text-muted uppercase">Notebooks</h2>
        <button type="button" aria-label="New notebook" title="New notebook" onClick={newNotebook} className="flex size-7 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-text">
          <Plus size={16} aria-hidden />
        </button>
      </div>

      {snap.notebooks.length === 0 && <p className="px-2.5 py-2 text-sm text-muted">No notebooks yet. Use + to make one.</p>}

      {snap.notebooks.map((nb, i) => {
        const open = !collapsed[nb.id];
        const sections = snap.sections[nb.id] ?? [];
        return (
          <div key={nb.id} className="flex flex-col gap-0.5">
            <div className="group flex h-9 items-center gap-1 rounded-lg pr-1 hover:bg-surface-2">
              <button
                type="button"
                aria-label={open ? `Collapse ${nb.name}` : `Expand ${nb.name}`}
                aria-expanded={open}
                onClick={() => setCollapsed((c) => ({ ...c, [nb.id]: open }))}
                className="flex size-7 shrink-0 items-center justify-center rounded-md text-muted"
              >
                {open ? <ChevronDown size={14} aria-hidden /> : <ChevronRight size={14} aria-hidden />}
              </button>
              <span className="size-3 shrink-0 rounded-[4px]" style={{ background: nb.color }} aria-hidden />
              {renaming?.kind === 'notebook' && renaming.id === nb.id ? (
                <InlineRename value={nb.name} label="Notebook name" onDone={finishRename} />
              ) : (
                <button
                  type="button"
                  onClick={() => onSelect({ notebookId: nb.id, sectionId: sections[0]?.id, pageId: undefined })}
                  onDoubleClick={() => setRenaming({ kind: 'notebook', id: nb.id })}
                  className="min-w-0 flex-1 truncate pl-1.5 text-left text-sm font-medium"
                >
                  {nb.name}
                </button>
              )}
              <RowMenu
                label={`${nb.name} options`}
                actions={[
                  { label: 'Rename', onSelect: () => setRenaming({ kind: 'notebook', id: nb.id }) },
                  { label: 'New section', onSelect: () => newSection(nb.id) },
                  { label: 'Move up', disabled: i === 0, onSelect: () => ws.moveBy('notebook', nb.id, -1) },
                  { label: 'Move down', disabled: i === snap.notebooks.length - 1, onSelect: () => ws.moveBy('notebook', nb.id, +1) },
                  { label: 'Delete notebook', danger: true, onSelect: () => ws.delete('notebook', nb.id) },
                ]}
              />
            </div>

            {open &&
              sections.map((s, j) => {
                const active = !trashOpen && sel.sectionId === s.id;
                return (
                  <div
                    key={s.id}
                    className={`group ml-7 flex h-[34px] items-center gap-2 rounded-lg pr-1 pl-2.5 ${active ? 'bg-accent-soft text-accent' : 'hover:bg-surface-2'}`}
                  >
                    <span className="h-4 w-[3px] shrink-0 rounded-full" style={{ background: s.color }} aria-hidden />
                    {renaming?.kind === 'section' && renaming.id === s.id ? (
                      <InlineRename value={s.name} label="Section name" onDone={finishRename} />
                    ) : (
                      <button
                        type="button"
                        aria-current={active ? 'true' : undefined}
                        onClick={() => onSelect({ notebookId: nb.id, sectionId: s.id, pageId: undefined })}
                        onDoubleClick={() => setRenaming({ kind: 'section', id: s.id })}
                        className={`min-w-0 flex-1 truncate text-left text-sm ${active ? 'font-semibold' : ''}`}
                      >
                        {s.name}
                      </button>
                    )}
                    <RowMenu
                      label={`${s.name} options`}
                      actions={[
                        { label: 'Rename', onSelect: () => setRenaming({ kind: 'section', id: s.id }) },
                        { label: 'Move up', disabled: j === 0, onSelect: () => ws.moveBy('section', s.id, -1) },
                        { label: 'Move down', disabled: j === sections.length - 1, onSelect: () => ws.moveBy('section', s.id, +1) },
                        { label: 'Delete section', danger: true, onSelect: () => ws.delete('section', s.id) },
                      ]}
                    />
                  </div>
                );
              })}
            {open && (
              <button type="button" onClick={() => newSection(nb.id)} className="ml-7 flex h-8 items-center gap-2 rounded-lg px-2.5 text-left text-sm text-muted hover:bg-surface-2 hover:text-text">
                <Plus size={14} aria-hidden />
                New section
              </button>
            )}
          </div>
        );
      })}

      <div className="mt-auto pt-4">
        <button
          type="button"
          onClick={onOpenTrash}
          aria-current={trashOpen ? 'true' : undefined}
          className={`flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-sm ${trashOpen ? 'bg-accent-soft font-semibold text-accent' : 'hover:bg-surface-2'}`}
        >
          <Trash2 size={18} aria-hidden />
          Trash
          {snap.trash.length > 0 && <span className="ml-auto text-xs text-muted">{snap.trash.length}</span>}
        </button>
      </div>
    </nav>
  );
}
