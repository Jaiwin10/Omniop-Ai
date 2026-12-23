'use client';

import { outage, type Setup, type TwinPart, traffic } from '@omniop/chronotwin';
import type { RateLimit } from '@omniop/contracts';
import { useState } from 'react';
import { en } from '../../lib/i18n/en';
import { useMoney } from '../money-provider';
import { NumberField } from './number-field';

const nameOf = (provider: string) => en.prooflab.keys.providers[provider] ?? provider;
const count = new Intl.NumberFormat('en', { maximumFractionDigits: 0 });
const small = new Intl.NumberFormat('en', { maximumSignificantDigits: 2 });
const perMinute = (n: number) => (n < 10 ? small : count).format(n);
const select =
  'block min-h-11 w-full rounded-xl border border-line-strong bg-surface px-3 py-2 text-fg focus-visible:border-focus';

/** Can the providers carry the busiest minute? Limits are the person's own: Omniop has no source. */
export function Traffic({
  id,
  setup,
  people,
  onChange,
}: {
  id: string;
  setup: Setup;
  people: number;
  onChange: (inputs: Setup['inputs']) => void;
}) {
  const t = en.twin.traffic;
  const [spike, setSpike] = useState(1);
  const { inputs } = setup;
  const setLimit = (provider: string, key: keyof RateLimit, n: number | undefined) => {
    const { [key]: _, ...rest } = inputs.limits[provider] ?? {};
    const next = n === undefined ? rest : { ...rest, [key]: n };
    const { [provider]: __, ...others } = inputs.limits;
    onChange({
      ...inputs,
      limits: Object.keys(next).length > 0 ? { ...others, [provider]: next } : others,
    });
  };
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 sm:items-end">
        <div>
          <label htmlFor={`${id}-spike`} className="mb-1 block text-sm">
            {t.spike}
          </label>
          <select
            id={`${id}-spike`}
            value={spike}
            onChange={(event) => setSpike(Number(event.target.value))}
            className={select}
          >
            {t.spikes.map(({ times, label }) => (
              <option key={times} value={times}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <NumberField
          id={`${id}-peak`}
          label={t.peak}
          value={inputs.peakHourPercent}
          min={5}
          max={100}
          onChange={(n) => n !== undefined && onChange({ ...inputs, peakHourPercent: n })}
        />
      </div>
      {traffic({ ...setup, people, spike }).map((p) => (
        <section
          key={p.providerId}
          aria-label={nameOf(p.providerId)}
          className="space-y-3 rounded-xl border border-line p-4"
        >
          <h4 className="font-medium text-sm">{nameOf(p.providerId)}</h4>
          <p className="text-sm">
            {t.load(
              perMinute(p.requestsPerMinute),
              perMinute(p.tokensPerMinute),
              count.format(p.busiestRequests),
            )}
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            {(['requestsPerMinute', 'tokensPerMinute'] as const).map((key) => (
              <NumberField
                key={key}
                id={`${id}-${p.providerId}-${key}`}
                label={t.fields[key]}
                value={inputs.limits[p.providerId]?.[key]}
                min={1}
                max={key === 'tokensPerMinute' ? 1_000_000_000_000 : 1_000_000_000}
                whole
                optional
                onChange={(n) => setLimit(p.providerId, key, n)}
              />
            ))}
          </div>
          <p role="status" className="text-sm">
            {t.status[p.status](
              p.refusedPercent,
              p.peopleAtLimit === null ? '' : count.format(p.peopleAtLimit),
            )}
          </p>
        </section>
      ))}
    </div>
  );
}

/** What stops when a provider is down, and what another option's model would cost instead. */
export function Outage({
  id,
  setup,
  alternatives,
}: {
  id: string;
  setup: Setup;
  alternatives: TwinPart[][];
}) {
  const t = en.twin.outage;
  const { about } = useMoney();
  const [hours, setHours] = useState(3);
  return (
    <div className="space-y-3">
      <div className="max-w-sm">
        <label htmlFor={`${id}-hours`} className="mb-1 block text-sm">
          {t.hours}
        </label>
        <select
          id={`${id}-hours`}
          value={hours}
          onChange={(event) => setHours(Number(event.target.value))}
          className={select}
        >
          {[1, 3, 8, 24].map((h) => (
            <option key={h} value={h}>
              {t.hour(h)}
            </option>
          ))}
        </select>
      </div>
      <ul className="space-y-3">
        {outage({ ...setup, hours, alternatives }).map((o) => (
          <li key={o.providerId} className="space-y-1 rounded-xl border border-line p-4 text-sm">
            <p className="font-medium">{t.down(nameOf(o.providerId))}</p>
            <p>{t.stops(o.parts, count.format(o.uses))}</p>
            {o.backups.map((b) => (
              <p key={b.part} className="text-muted">
                {t.backup(b.part, b.displayName, nameOf(b.providerId), about(b.extraUsd))}
              </p>
            ))}
            {o.backups.length === 0 ? <p className="text-muted">{t.noBackup}</p> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
