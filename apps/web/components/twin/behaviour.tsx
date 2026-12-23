'use client';

import { relevantFactors, type TwinPart } from '@omniop/chronotwin';
import { TWIN_ASSUMPTIONS, TWIN_LIMITS, type TwinFactor, type TwinInputs } from '@omniop/contracts';
import { en } from '../../lib/i18n/en';
import { NumberField } from './number-field';

/** How the app usually behaves, and how it does in a bad month. Omniop's guesses until changed. */
export function BehaviourFields({
  id,
  parts,
  inputs,
  onChange,
}: {
  id: string;
  parts: TwinPart[];
  inputs: TwinInputs;
  onChange: (inputs: TwinInputs) => void;
}) {
  const t = en.twin.behaviour;
  const set = (f: TwinFactor, side: 'usual' | 'worst', n: number | undefined) => {
    if (n === undefined) return;
    const range = { ...inputs[f], [side]: n };
    // The bad month is never better than the usual one: the other side follows.
    if (range.worst < range.usual) range[side === 'usual' ? 'worst' : 'usual'] = n;
    onChange({ ...inputs, [f]: range });
  };
  return (
    <div className="space-y-4">
      <p className="text-muted text-sm">{t.lede}</p>
      {relevantFactors(parts).map((f) => (
        <fieldset
          key={f}
          className="grid gap-x-4 gap-y-2 sm:grid-cols-[1fr_7rem_7rem] sm:items-end"
        >
          <legend className="contents">
            <span className="block text-sm sm:self-center">
              {t.factors[f].label}
              <span className="block text-muted">{t.factors[f].help}</span>
            </span>
          </legend>
          <div className="grid grid-cols-2 gap-3 sm:contents">
            {(['usual', 'worst'] as const).map((side) => (
              <NumberField
                key={side}
                id={`${id}-${f}-${side}`}
                label={t[side]}
                value={inputs[f][side]}
                min={TWIN_LIMITS[f].min}
                max={TWIN_LIMITS[f].max}
                onChange={(n) => set(f, side, n)}
              />
            ))}
          </div>
        </fieldset>
      ))}
      <ul className="list-disc space-y-1 pl-5 text-muted text-sm">
        {t.fixed(TWIN_ASSUMPTIONS).map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </div>
  );
}
