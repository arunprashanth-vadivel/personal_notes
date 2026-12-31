import { useEffect, useRef, useState } from 'react';

/** A text field that replaces a label while renaming. Enter or leaving the field saves; Escape cancels. */
export function InlineRename({
  value,
  label,
  onDone,
}: {
  value: string;
  label: string;
  onDone: (name: string | null) => void;
}) {
  const [text, setText] = useState(value);
  const ref = useRef<HTMLInputElement>(null);
  const done = useRef(false);

  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);

  const finish = (save: boolean) => {
    if (done.current) return;
    done.current = true;
    const name = text.trim();
    onDone(save && name && name !== value ? name : null);
  };

  return (
    <input
      ref={ref}
      aria-label={label}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.key === 'Enter') finish(true);
        if (e.key === 'Escape') finish(false);
      }}
      onBlur={() => finish(true)}
      className="h-7 min-w-0 flex-1 rounded-input border border-border bg-surface px-2 text-sm text-text shadow-ring outline-none"
    />
  );
}
