import type { ModelDetail } from '@omniop/contracts';
import { en } from '../../lib/i18n/en';
import { modelHref } from './format';
import { GROUPS } from './groups';
import { ValueCell } from './value-cell';

/** Models side by side, field by field. Differences are marked in words; there is no winner. */
export function Compare({ details }: { details: ModelDetail[] }) {
  const t = en.models;
  const shown = (d: ModelDetail, field: string) => {
    const f = d.model.fields[field];
    return f && f.value !== null ? f.value : `(${f?.status ?? 'unknown'})`;
  };
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[40rem] text-sm">
        <thead>
          <tr>
            <th className="px-3 pb-2 text-left font-medium text-muted">
              <span className="sr-only">Field</span>
            </th>
            {details.map((d) => (
              <th
                key={`${d.model.providerId}/${d.model.modelKey}`}
                className="px-3 pb-2 text-left align-bottom"
              >
                <a
                  href={modelHref(d.model.providerId, d.model.modelKey)}
                  className="font-medium hover:underline"
                >
                  {d.model.displayName}
                </a>
                <span className="block font-normal text-muted">{d.model.providerName}</span>
              </th>
            ))}
          </tr>
        </thead>
        {GROUPS.map((group) => (
          <tbody key={group.id}>
            <tr>
              <th
                colSpan={details.length + 1}
                className="px-3 pt-6 pb-2 text-left font-medium text-base"
              >
                {t.groups[group.id]}
              </th>
            </tr>
            {group.fields.map((field) => {
              const differs = new Set(details.map((d) => shown(d, field))).size > 1;
              return (
                <tr key={field} className={differs ? 'bg-raised' : undefined}>
                  <th
                    scope="row"
                    className="border-line border-t px-3 py-3 text-left align-top font-normal text-muted"
                  >
                    {t.fields[field]}
                    {differs ? (
                      <span className="mt-1 block w-fit rounded-full border border-line-strong px-2 py-0.5 text-fg text-xs">
                        {t.differs}
                      </span>
                    ) : null}
                  </th>
                  {details.map((d) => (
                    <td
                      key={`${d.model.providerId}/${d.model.modelKey}`}
                      className="border-line border-t px-3 py-3 align-top"
                    >
                      <ValueCell field={field} resolved={d.model.fields[field]} />
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        ))}
      </table>
    </div>
  );
}
