import { CLOSING, LEVELS, LIMIT_NAMES, LIMIT_STATES, MESSAGES } from './messages';
import type { Level, Report } from './rules';

const LEVEL_ORDER: Level[] = ['fix', 'check', 'tip'];
const many = (n: number, one: string, more: string) =>
  `${n.toLocaleString('en')} ${n === 1 ? one : more}`;

/** The result in one line. */
export function headline(report: Report): string {
  const n = (level: Level) => report.findings.filter((f) => f.level === level).length;
  if (report.calls.length === 0 && report.findings.length === 0) {
    return `No AI calls that Omniop recognises in ${many(report.files, 'file', 'files')}.`;
  }
  const said = LEVEL_ORDER.filter((l) => n(l) > 0).map((l) => `${n(l)} ${LEVELS[l].one}`);
  const where = `${many(report.calls.length, 'AI call', 'AI calls')} in ${many(report.files, 'file', 'files')}`;
  return `${where}: ${said.length > 0 ? said.join(', ') : 'nothing found on this list'}.`;
}

/** The report as plain text for a terminal. Findings of one kind are told once, with their places. */
export function plainReport(report: Report): string {
  const lines = [headline(report)];
  if (report.plan) lines.push(`Held against the plan "${report.plan}".`);
  for (const level of LEVEL_ORDER) {
    const findings = report.findings.filter((f) => f.level === level);
    if (findings.length === 0) continue;
    lines.push('', LEVELS[level].title.toUpperCase());
    const groups = new Map<string, typeof findings>();
    for (const f of findings) {
      const key = MESSAGES[f.rule](f.detail).title;
      groups.set(key, [...(groups.get(key) ?? []), f]);
    }
    for (const [title, group] of groups) {
      const [first] = group;
      if (!first) continue;
      const message = MESSAGES[first.rule](first.detail);
      lines.push('', `  ${title}`);
      for (const f of group) lines.push(`    ${f.path}:${f.line}  ${f.code}`);
      lines.push(`    Why: ${message.why}`, `    Do:  ${message.how}`);
      if (group.some((f) => f.edit)) lines.push('    --fix can make this change.');
    }
  }
  if (report.limits.length > 0) {
    lines.push('', 'PLANNED LIMITS');
    for (const l of report.limits) {
      lines.push(`  ${LIMIT_NAMES[l.guard](l.value)}: ${LIMIT_STATES[l.state].toLowerCase()}`);
    }
  }
  const notes = [
    ...(report.lookedUp
      ? []
      : ['Model names were not looked up: nothing here covers prices or retirement dates.']),
    ...(report.partly.length > 0
      ? [`Could not read completely: ${report.partly.join(', ')}.`]
      : []),
    ...(report.skipped.length > 0
      ? [`Left out (too large or too many): ${report.skipped.join(', ')}.`]
      : []),
    CLOSING,
  ];
  lines.push('', ...notes);
  return `${lines.join('\n')}\n`;
}

const escaped = (text: string) =>
  text.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
const property = (text: string) => escaped(text).replace(/:/g, '%3A').replace(/,/g, '%2C');

/** GitHub's own format for notes on the lines of a pull request. */
export function annotations(report: Report): string {
  const kind: Record<Level, string> = { fix: 'error', check: 'warning', tip: 'notice' };
  return report.findings
    .map((f) => {
      const m = MESSAGES[f.rule](f.detail);
      return `::${kind[f.level]} file=${property(f.path)},line=${f.line},title=${property(m.title)}::${escaped(`${m.why} ${m.how}`)}`;
    })
    .join('\n');
}
