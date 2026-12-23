import type { EconomicsRow } from '@omniop/economics';
import { en } from '../../lib/i18n/en';
import { type Currency, formatMoney } from '../../lib/money';

const count = new Intl.NumberFormat('en');
type Show = (amount: string) => string;
type Line = { key: keyof typeof en.economics.rows; value: (r: EconomicsRow, show: Show) => string };
const LINES: Line[] = [
  { key: 'paying', value: (r) => count.format(r.payingCustomers) },
  { key: 'ai', value: (r, show) => show(r.ai) },
  { key: 'other', value: (r, show) => show(r.other) },
  { key: 'fees', value: (r, show) => show(r.fees) },
  { key: 'total', value: (r, show) => show(r.total) },
  { key: 'perPerson', value: (r, show) => show(r.perPerson) },
  { key: 'revenue', value: (r, show) => show(r.revenue) },
  { key: 'margin', value: (r, show) => show(r.margin) },
];

/** Each cost line at each audience size. Scrolls inside its own box on narrow screens. */
export function EconomicsTable({
  rows,
  currency,
}: {
  rows: EconomicsRow[];
  /** The currency of the figures the rows were worked out from. */
  currency: Currency;
}) {
  const t = en.economics;
  // A true minus sign for a loss.
  const show: Show = (amount) =>
    amount.startsWith('-')
      ? `−${formatMoney(amount.slice(1), currency)}`
      : formatMoney(amount, currency);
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
                    {line.value(r, show)}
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
