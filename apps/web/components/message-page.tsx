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
      <LensMark className="mb-6 size-10" />
      <h1 id="message-title" className="page-title">
        {title}
      </h1>
      <p className="page-lede">{lede}</p>
      <div className="mt-6 flex flex-wrap items-center gap-3">{children}</div>
    </section>
  );
}

export const primaryAction = 'btn btn-primary';
export const secondaryAction = 'btn btn-plain';
