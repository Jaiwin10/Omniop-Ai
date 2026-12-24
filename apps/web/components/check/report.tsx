'use client';

import type { Finding, Level, LimitCheck } from '@omniop/archcompiler';
import { type ReactNode, useMemo, useState } from 'react';
import { en } from '../../lib/i18n/en';
import { CheckIcon, CrossIcon, DashIcon } from '../icons';
import { ScrollBox } from '../scroll-box';
import type { Checked } from './code-check';
import { download } from './files';

const LEVELS: Level[] = ['fix', 'check', 'tip'];
const SHOWN = 3;
const MARK: Record<LimitCheck['state'], () => ReactNode> = {
  built: CheckIcon,
  missing: CrossIcon,
  unseen: DashIcon,
};

function Places({ findings }: { findings: Finding[] }) {
  return (
    <ul className="space-y-2">
      {findings.map((f) => (
        <li key={`${f.path}:${f.line}`} className="min-w-0">
          <p className="break-all font-mono text-muted text-xs">
            {f.path}:{f.line}
          </p>
          <pre
            // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrollable region must be reachable by keyboard
            tabIndex={0}
            className="mt-1 overflow-x-auto rounded-lg bg-raised px-3 py-2 font-mono text-sm"
          >
            {f.code}
          </pre>
          {f.edit ? (
            <p className="mt-1 text-sm">
              {en.check.ready}{' '}
              <code className="break-all font-mono">{f.edit.text.replace(/^,/, '').trim()}</code>
            </p>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

/** What the check found, worst first. Findings of one kind are explained once, with their places. */
export function CheckReport({ checked: { engine, files, report } }: { checked: Checked }) {
  const t = en.check;
  const { MESSAGES, LIMIT_NAMES, LIMIT_STATES, CLOSING } = engine;
  const [copied, setCopied] = useState(false);
  const fixes = useMemo(
    () =>
      files.flatMap((file) => {
        const { text, fixed } = engine.applyEdits(file, report.findings);
        return fixed > 0 ? [{ path: file.path, text, fixed }] : [];
      }),
    [engine, files, report],
  );
  const groups = (level: Level) => {
    const byTitle = new Map<string, Finding[]>();
    for (const f of report.findings.filter((x) => x.level === level)) {
      const { title } = MESSAGES[f.rule](f.detail);
      byTitle.set(title, [...(byTitle.get(title) ?? []), f]);
    }
    return [...byTitle];
  };

  return (
    <section aria-labelledby="check-result" className="space-y-8 border-line border-t pt-6">
      <div className="space-y-2">
        <h3 id="check-result" tabIndex={-1} className="part-title outline-none">
          {engine.headline(report)}
        </h3>
        {report.plan ? <p className="text-muted text-sm">{t.against(report.plan)}</p> : null}
      </div>

      {report.limits.length > 0 ? (
        <div className="space-y-2">
          <h4 className="font-medium">{t.limits}</h4>
          <ul className="divide-y divide-line border-line border-y">
            {report.limits.map((l) => {
              const Mark = MARK[l.state];
              return (
                <li
                  key={l.guard}
                  className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-3 text-sm"
                >
                  <span>{LIMIT_NAMES[l.guard](l.value)}</span>
                  <span
                    className={`flex items-center gap-1.5 ${l.state === 'missing' ? '' : 'text-muted'}`}
                  >
                    <Mark />
                    {LIMIT_STATES[l.state]}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      {LEVELS.map((level) => {
        const found = groups(level);
        if (found.length === 0) return null;
        return (
          <div key={level} className="space-y-4">
            <h4 className="font-medium text-lg">{engine.LEVELS[level].title}</h4>
            <ul>
              {found.map(([title, findings]) => {
                const [first] = findings;
                if (!first) return null;
                const message = MESSAGES[first.rule](first.detail);
                const more = findings.slice(SHOWN);
                return (
                  <li key={title} className="row space-y-3">
                    <h5 className="font-medium">{title}</h5>
                    <p className="max-w-[52ch] text-muted text-sm">{message.why}</p>
                    <Places findings={findings.slice(0, SHOWN)} />
                    {more.length > 0 ? (
                      <details>
                        <summary className="link inline-flex min-h-11 cursor-pointer items-center text-sm">
                          {t.more(more.length)}
                        </summary>
                        <Places findings={more} />
                      </details>
                    ) : null}
                    <p className="max-w-[52ch] text-sm">
                      <span className="font-medium">{t.todo}</span> {message.how}
                    </p>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}

      {report.findings.length > 0 ? (
        <div className="space-y-3">
          <h4 className="font-medium">{t.fixing}</h4>
          <p className="max-w-[52ch] text-muted text-sm">{t.briefHint}</p>
          <button
            type="button"
            onClick={() =>
              void navigator.clipboard.writeText(engine.brief(report)).then(
                () => setCopied(true),
                () => setCopied(false),
              )
            }
            className="btn btn-primary"
          >
            {copied ? en.copy.copied : t.copyBrief}
          </button>
          {fixes.length > 0 ? (
            <ul className="space-y-2 pt-2">
              {fixes.map((f) => (
                <li key={f.path} className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                  <button
                    type="button"
                    onClick={() => download(f.path.split('/').at(-1) ?? f.path, f.text)}
                    className="inline-flex min-h-11 items-center break-all link text-left"
                  >
                    {t.download(f.path)}
                  </button>
                  <span className="text-muted">{t.changes(f.fixed)}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {report.calls.length > 0 ? (
        <details>
          <summary className="link inline-flex min-h-11 cursor-pointer items-center text-sm">
            {t.calls(report.calls.length)}
          </summary>
          <ScrollBox label={t.calls(report.calls.length)}>
            <table className="w-full min-w-xl text-sm">
              <thead>
                <tr className="border-line-strong border-b text-muted">
                  {[t.columns.place, t.columns.library, t.columns.model].map((label) => (
                    <th key={label} scope="col" className="py-2 pr-3 text-left font-medium">
                      {label}
                    </th>
                  ))}
                  <th scope="col" className="py-2 pl-3 text-right font-medium">
                    {t.columns.limit}
                  </th>
                </tr>
              </thead>
              <tbody>
                {report.calls.map((c) => (
                  <tr key={`${c.path}:${c.line}`} className="border-line border-b">
                    <th scope="row" className="py-2 pr-3 text-left font-mono font-normal text-xs">
                      {c.path}:{c.line}
                    </th>
                    <td className="py-2 pr-3">{c.library}</td>
                    <td className="py-2 pr-3">{c.models.join(', ') || t.elsewhere}</td>
                    <td className="py-2 pl-3 text-right tabular-nums">
                      {typeof c.answerLimit === 'number'
                        ? c.answerLimit.toLocaleString('en')
                        : t.answerLimit[c.answerLimit]}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollBox>
        </details>
      ) : null}

      <ul className="list-disc space-y-1 pl-5 text-muted text-sm">
        <li>{CLOSING}</li>
        {report.lookedUp ? null : <li>{t.notLookedUp}</li>}
        {report.partly.length > 0 ? <li>{t.partly(report.partly)}</li> : null}
        {report.skipped.length > 0 ? <li>{t.skipped(report.skipped.length)}</li> : null}
      </ul>
    </section>
  );
}
