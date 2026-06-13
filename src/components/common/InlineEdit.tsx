import { useState, useRef } from 'react';

interface Props {
  value: string;
  onCommit: (value: string) => void;
  ariaLabel: string;
  multiline?: boolean;
  placeholder?: string;
  displayClassName?: string;
  inputClassName?: string;
}

export default function InlineEdit({
  value,
  onCommit,
  ariaLabel,
  multiline = false,
  placeholder = '',
  displayClassName = '',
  inputClassName = '',
}: Props) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const cancelled = useRef(false);

  const start = () => {
    cancelled.current = false;
    setDraft(value);
    setEditing(true);
  };

  const commit = () => {
    if (cancelled.current) {
      cancelled.current = false;
      return;
    }
    setEditing(false);
    if (draft !== value) onCommit(draft);
  };

  const cancel = () => {
    cancelled.current = true;
    setEditing(false);
    setDraft(value);
  };

  const stop = (e: React.MouseEvent) => e.stopPropagation();

  if (editing) {
    if (multiline) {
      return (
        <textarea
          autoFocus
          aria-label={ariaLabel}
          className={inputClassName}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onMouseDown={stop}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              cancel();
            }
          }}
        />
      );
    }
    return (
      <input
        autoFocus
        type="text"
        aria-label={ariaLabel}
        className={inputClassName}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onMouseDown={stop}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            commit();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            cancel();
          }
        }}
      />
    );
  }

  return (
    <span
      role="button"
      tabIndex={0}
      aria-label={value ? undefined : ariaLabel}
      className={displayClassName}
      onMouseDown={stop}
      onClick={start}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          start();
        }
      }}
    >
      {value || <span className="text-gray-400">{placeholder}</span>}
    </span>
  );
}
