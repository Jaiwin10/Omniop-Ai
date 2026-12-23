'use client';

import { useEffect, useState } from 'react';

const control =
  'block min-h-11 w-full rounded-xl border border-line-strong bg-surface px-3 py-2 text-fg tabular-nums focus-visible:border-focus';

/**
 * A number that is only passed on while it is valid. What is typed stays as typed until the field
 * is left, when an unusable value goes back to the last good one.
 */
export function NumberField({
  id,
  label,
  hideLabel,
  value,
  min,
  max,
  whole,
  optional,
  describedBy,
  onChange,
}: {
  id: string;
  label: string;
  hideLabel?: boolean;
  value: number | undefined;
  min: number;
  max: number;
  whole?: boolean;
  /** An empty field means "none" instead of "not finished typing". */
  optional?: boolean;
  describedBy?: string;
  onChange: (value: number | undefined) => void;
}) {
  const text = value === undefined ? '' : String(value);
  const [draft, setDraft] = useState(text);
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    if (!editing) setDraft(text);
  }, [text, editing]);

  function type(next: string) {
    setDraft(next);
    if (next.trim() === '') {
      if (optional) onChange(undefined);
      return;
    }
    const n = Number(next);
    if (Number.isFinite(n) && n >= min && n <= max && (!whole || Number.isInteger(n))) onChange(n);
  }

  return (
    <div>
      <label htmlFor={id} className={hideLabel ? 'sr-only' : 'mb-1 block text-sm'}>
        {label}
      </label>
      <input
        id={id}
        inputMode={whole ? 'numeric' : 'decimal'}
        autoComplete="off"
        aria-describedby={describedBy}
        value={draft}
        onFocus={() => setEditing(true)}
        onBlur={() => setEditing(false)}
        onChange={(event) => type(event.target.value)}
        className={control}
      />
    </div>
  );
}
