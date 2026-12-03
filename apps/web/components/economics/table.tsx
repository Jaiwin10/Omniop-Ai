import type { EconomicsRow } from '@omniop/economics';
import { en } from '../../lib/i18n/en';
import { formatUsd } from '../../lib/money';

const count = new Intl.NumberFormat('en');
/** A signed amount: a true minus sign for a loss. */
const signedUsd = (usd: string) =>
  usd.startsWith('-') ? `−${formatUsd(usd.slice(1))}` : formatUsd(usd);

type Line = { key: keyof typeof en.economics.rows; value: (r: EconomicsRow) => string };
const LINES: Line[] = [
  { key: 'paying', value: (r) => count.format(r.payingCustomers) },
  { key: 'ai', value: (r) => formatUsd(r.aiUsd) },
  { key: 'other', value: (r) => formatUsd(r.otherUsd) },
  { key: 'fees', value: (r) => formatUsd(r.feesUsd) },
  { key: 'total', value: (r) => formatUsd(r.totalUsd) },
  { key: 'perPerson', value: (r) => formatUsd(r.perPersonUsd) },
  { key: 'revenue', value: (r) => formatUsd(r.revenueUsd) },
  { key: 'margin', value: (r) => signedUsd(r.marginUsd) },
];

/** Each cost line at each audience size. Scrolls inside its own box on narrow screens. */
export function EconomicsTable({ rows }: { rows: EconomicsRow[] }) {
  const t = en.economics;
  return (
    <div>
      <h3 id="economics-table-title" className="mb-2 font-medium">
        {t.tableCaption}
      </h3>
      {/* The title stays outside the scrolling box so it is never cut off on a phone. */}
      <div className="overflow-x-auto">
        <table aria-labelledby="economics-table-title" className="w-full min-w-[34rem] text-sm">
          <thead>
            <tr className="border-line border-b">
              <td />
              {rows.map((r) => (
                <th
                  key={r.people}
                  scope="col"
                  className="whitespace-nowrap px-2 py-2 text-right font-medium"
                >
                  {t.people(count.format(r.people))}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {LINES.map((line) => (
              <tr
                key={line.key}
                className={
                  line.key === 'total' || line.key === 'margin'
                    ? 'border-line border-t font-medium'
                    : ''
                }
              >
                <th scope="row" className="py-2 pr-2 text-left font-normal">
                  {t.rows[line.key]}
                </th>
                {rows.map((r) => (
                  <td
                    key={r.people}
                    className="whitespace-nowrap px-2 py-2 text-right tabular-nums"
                  >
                    {line.value(r)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
