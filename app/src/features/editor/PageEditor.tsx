import { useEffect, useState } from 'react';
import type * as Y from 'yjs';
import { EditorContent, useEditor, useEditorState } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Collaboration from '@tiptap/extension-collaboration';
import { Bold, Code, Heading1, Heading2, Italic, List, ListOrdered, Quote, Redo2, Strikethrough, Undo2 } from 'lucide-react';
import { firstText, itemsOf } from '../notebooks/page';

/**
 * The page's text box: a TipTap editor bound to the page document's first item, so every
 * keystroke is merged by Yjs and synced (encrypted) to the other devices.
 */
export function PageEditor({ doc }: { doc: Y.Doc }) {
  const [fragment, setFragment] = useState(() => firstText(doc));

  // A page created on another device may arrive a moment after it is opened here.
  useEffect(() => {
    if (fragment) return;
    const items = itemsOf(doc);
    const check = () => setFragment(firstText(doc));
    items.observe(check);
    check();
    return () => items.unobserve(check);
  }, [doc, fragment]);

  if (!fragment) {
    return (
      <p role="status" className="text-muted">
        Waiting for this page to arrive from your other device…
      </p>
    );
  }
  return <BoundEditor fragment={fragment} />;
}

function BoundEditor({ fragment }: { fragment: Y.XmlFragment }) {
  const editor = useEditor(
    {
      extensions: [StarterKit.configure({ undoRedo: false }), Collaboration.configure({ fragment })],
      editorProps: { attributes: { 'aria-label': 'Page text', 'aria-multiline': 'true', role: 'textbox' } },
    },
    [fragment],
  );

  const state = useEditorState({
    editor,
    selector: ({ editor: e }) =>
      e
        ? {
            bold: e.isActive('bold'),
            italic: e.isActive('italic'),
            strike: e.isActive('strike'),
            h1: e.isActive('heading', { level: 1 }),
            h2: e.isActive('heading', { level: 2 }),
            bullet: e.isActive('bulletList'),
            ordered: e.isActive('orderedList'),
            quote: e.isActive('blockquote'),
            code: e.isActive('codeBlock'),
          }
        : null,
  });

  if (!editor) return null;
  const chain = () => editor.chain().focus();
  const tools: Array<{ label: string; key: string; icon: React.ReactNode; on?: boolean; run: () => void }> = [
    { label: 'Bold', key: 'Ctrl+B', icon: <Bold size={16} />, on: state?.bold, run: () => chain().toggleBold().run() },
    { label: 'Italic', key: 'Ctrl+I', icon: <Italic size={16} />, on: state?.italic, run: () => chain().toggleItalic().run() },
    { label: 'Strikethrough', key: 'Ctrl+Shift+S', icon: <Strikethrough size={16} />, on: state?.strike, run: () => chain().toggleStrike().run() },
    { label: 'Heading 1', key: 'Ctrl+Alt+1', icon: <Heading1 size={16} />, on: state?.h1, run: () => chain().toggleHeading({ level: 1 }).run() },
    { label: 'Heading 2', key: 'Ctrl+Alt+2', icon: <Heading2 size={16} />, on: state?.h2, run: () => chain().toggleHeading({ level: 2 }).run() },
    { label: 'Bullet list', key: 'Ctrl+Shift+8', icon: <List size={16} />, on: state?.bullet, run: () => chain().toggleBulletList().run() },
    { label: 'Numbered list', key: 'Ctrl+Shift+7', icon: <ListOrdered size={16} />, on: state?.ordered, run: () => chain().toggleOrderedList().run() },
    { label: 'Quote', key: 'Ctrl+Shift+B', icon: <Quote size={16} />, on: state?.quote, run: () => chain().toggleBlockquote().run() },
    { label: 'Code block', key: 'Ctrl+Alt+C', icon: <Code size={16} />, on: state?.code, run: () => chain().toggleCodeBlock().run() },
  ];

  return (
    <div className="flex flex-col gap-3">
      <div
        role="toolbar"
        aria-label="Formatting"
        // keep the cursor in the text when a button is clicked with the mouse
        onMouseDown={(e) => e.preventDefault()}
        className="flex flex-wrap items-center gap-0.5 self-start rounded-card border border-border bg-surface p-1 shadow-soft">
        {tools.map((t) => (
          <button
            key={t.label}
            type="button"
            aria-label={t.label}
            title={`${t.label} (${t.key})`}
            aria-pressed={t.on ?? false}
            onClick={t.run}
            className="flex size-8 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-text aria-pressed:bg-accent-soft aria-pressed:text-accent"
          >
            {t.icon}
          </button>
        ))}
        <span className="mx-1 h-5 w-px bg-border" aria-hidden />
        <button type="button" aria-label="Undo" title="Undo (Ctrl+Z)" onClick={() => chain().undo().run()} className="flex size-8 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-text">
          <Undo2 size={16} />
        </button>
        <button type="button" aria-label="Redo" title="Redo (Ctrl+Y)" onClick={() => chain().redo().run()} className="flex size-8 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-text">
          <Redo2 size={16} />
        </button>
      </div>
      <div className="pn-editor rounded-card border border-border bg-surface px-6 py-5 shadow-soft">
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}
