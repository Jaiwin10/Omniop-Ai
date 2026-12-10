import { Fragment, type ReactNode } from 'react';

/** `**bold**` and `code` inside a line; everything else is plain text (React escapes it). */
function inline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    const at = match.index ?? 0;
    if (at > last) out.push(text.slice(last, at));
    const token = match[0];
    out.push(
      token.startsWith('**') ? (
        <strong key={at}>{token.slice(2, -2)}</strong>
      ) : (
        <code key={at} className="font-mono text-[0.9em]">
          {token.slice(1, -1)}
        </code>
      ),
    );
    last = at + token.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/** Gives each item a key fixed by its place in the generated text (which never reorders). */
const keyed = <T,>(items: T[], prefix: string) =>
  items.map((value, n) => ({ key: `${prefix}${n}`, value }));

/** Table cells split on unescaped pipes, with `\\|` turned back into `|`. */
const cells = (row: string) =>
  row
    .trim()
    .replace(/^\||\|$/g, '')
    .split(/(?<!\\)\|/)
    .map((c) => c.trim().replace(/\\\|/g, '|'));

/**
 * Renders the Markdown subset Omniop's handoff generates (headings, paragraphs, lists, tables,
 * quotes, code blocks) as React elements. It never injects HTML, so text from a brief stays text.
 */
export function Markdown({ text }: { text: string }) {
  const lines = text.split('\n');
  const blocks: ReactNode[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i] ?? '';
    const key = blocks.length;
    if (line.startsWith('```')) {
      const body: string[] = [];
      i += 1;
      while (i < lines.length && !(lines[i] ?? '').startsWith('```')) body.push(lines[i++] ?? '');
      i += 1;
      blocks.push(
        <pre key={key} className="overflow-x-auto rounded-lg bg-raised p-3 font-mono text-xs">
          {body.join('\n')}
        </pre>,
      );
    } else if (/^#{1,3} /.test(line)) {
      const level = line.indexOf(' ');
      const content = inline(line.slice(level + 1));
      blocks.push(
        level === 1 ? (
          <h1 key={key} className="mt-1 font-medium text-xl">
            {content}
          </h1>
        ) : level === 2 ? (
          <h2 key={key} className="mt-5 font-medium text-lg">
            {content}
          </h2>
        ) : (
          <h3 key={key} className="mt-4 font-medium">
            {content}
          </h3>
        ),
      );
      i += 1;
    } else if (line.startsWith('|')) {
      const rows: string[][] = [];
      while (i < lines.length && (lines[i] ?? '').startsWith('|'))
        rows.push(cells(lines[i++] ?? ''));
      const [head, , ...body] = rows;
      blocks.push(
        <div key={key} className="my-3 overflow-x-auto">
          <table className="w-full min-w-[32rem] text-sm">
            <thead>
              <tr className="border-line border-b text-left">
                {keyed(head ?? [], 'h').map(({ key: k, value: c }) => (
                  <th key={k} scope="col" className="py-1.5 pr-3 font-medium">
                    {inline(c)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {keyed(body, 'r').map(({ key: rk, value: r }) => (
                <tr key={rk} className="border-line border-b align-top">
                  {keyed(r, 'c').map(({ key: ck, value: c }) => (
                    <td key={ck} className="py-1.5 pr-3">
                      {inline(c)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
    } else if (/^(- |\d+\. )/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^(- |\d+\. )/.test(lines[i] ?? ''))
        items.push((lines[i++] ?? '').replace(/^(- |\d+\. )/, ''));
      blocks.push(
        <ul key={key} className="my-2 list-disc space-y-1 pl-5">
          {keyed(items, 'i').map(({ key: ik, value: item }) => (
            <li key={ik}>{inline(item)}</li>
          ))}
        </ul>,
      );
    } else if (line.startsWith('> ')) {
      blocks.push(
        <p key={key} className="my-2 border-line-strong border-l-2 pl-3 text-muted text-sm">
          {inline(line.slice(2))}
        </p>,
      );
      i += 1;
    } else if (line.trim() === '' || line === '---') {
      i += 1;
    } else {
      blocks.push(
        <p key={key} className="my-2">
          {inline(line)}
        </p>,
      );
      i += 1;
    }
  }
  return <Fragment>{blocks}</Fragment>;
}
