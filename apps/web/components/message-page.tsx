import type { ReactNode } from 'react';
import { LensMark } from './brand/lens-mark';

/** A whole page that says one thing and offers the next step (not found, did not load). */
export function MessagePage({
  title,
  lede,
  children,
}: {
  title: string;
  lede: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby="message-title"
      className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-5 py-16"
    >
      <LensMark className="mb-6 size-14" />
      <h1 id="message-title" className="font-medium text-3xl leading-tight tracking-[-0.03em]">
        {title}
      </h1>
      <p className="mt-2 text-muted">{lede}</p>
      <div className="mt-6 flex flex-wrap items-center gap-3">{children}</div>
    </section>
  );
}

export const primaryAction =
  'inline-flex min-h-11 items-center rounded-full bg-accent px-5 font-medium text-on-accent';
export const secondaryAction =
  'inline-flex min-h-11 items-center rounded-full border border-line-strong px-5 hover:bg-raised';
