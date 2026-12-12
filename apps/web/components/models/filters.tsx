'use client';

import { useId } from 'react';
import { en } from '../../lib/i18n/en';
import { Checkbox } from './checkbox';

const input =
  'block min-h-11 w-full rounded-xl border border-line-strong bg-surface px-3 text-fg text-sm focus-visible:border-focus';
const CONTEXTS = ['8000', '32000', '128000', '200000', '1000000'];
const MODALITIES = ['image', 'audio', 'video', 'pdf'];

/** Explorer filters. Values are the URL's query parameters; empty means "any". */
export function Filters(props: {
  params: URLSearchParams;
  onChange: (key: string, value: string) => void;
}) {
  const t = en.models.filters;
  const id = useId();
  const get = (key: string) => props.params.get(key) ?? '';
  const field = (key: string, label: string, control: React.ReactNode) => (
    <div className="space-y-1">
      <label htmlFor={`${id}-${key}`} className="block font-medium text-sm">
        {label}
      </label>
      {control}
    </div>
  );
  const check = (key: string, label: string) => (
    <Checkbox
      checked={get(key) === 'true'}
      onChange={(on) => props.onChange(key, on ? 'true' : '')}
      label={label}
    />
  );
  return (
    <fieldset className="space-y-4">
      <legend className="sr-only">{t.title}</legend>
      {field(
        'q',
        t.search,
        <input
          id={`${id}-q`}
          type="search"
          value={get('q')}
          onChange={(event) => props.onChange('q', event.target.value)}
          className={input}
        />,
      )}
      {field(
        'maxInputPrice',
        t.maxInputPrice,
        <input
          id={`${id}-maxInputPrice`}
          type="number"
          min="0"
          step="0.01"
          inputMode="decimal"
          value={get('maxInputPrice')}
          onChange={(event) => props.onChange('maxInputPrice', event.target.value)}
          className={input}
        />,
      )}
      {field(
        'maxOutputPrice',
        t.maxOutputPrice,
        <input
          id={`${id}-maxOutputPrice`}
          type="number"
          min="0"
          step="0.01"
          inputMode="decimal"
          value={get('maxOutputPrice')}
          onChange={(event) => props.onChange('maxOutputPrice', event.target.value)}
          className={input}
        />,
      )}
      {field(
        'minContext',
        t.minContext,
        <select
          id={`${id}-minContext`}
          value={get('minContext')}
          onChange={(event) => props.onChange('minContext', event.target.value)}
          className={input}
        >
          <option value="">{t.anyContext}</option>
          {CONTEXTS.map((size) => (
            <option key={size} value={size}>
              {Number(size).toLocaleString('en')} tokens
            </option>
          ))}
        </select>,
      )}
      {field(
        'inputModality',
        t.inputModality,
        <select
          id={`${id}-inputModality`}
          value={get('inputModality')}
          onChange={(event) => props.onChange('inputModality', event.target.value)}
          className={input}
        >
          <option value="">{t.anyModality}</option>
          {MODALITIES.map((m) => (
            <option key={m} value={m}>
              {en.models.modalities[m] ?? m}
            </option>
          ))}
        </select>,
      )}
      <div>
        {check('toolCall', t.toolCall)}
        {check('reasoning', t.reasoning)}
        {check('openWeights', t.openWeights)}
        {check('includeRetired', t.includeRetired)}
        {check('excludeFree', t.excludeFree)}
        {check('directOnly', t.directOnly)}
      </div>
      {field(
        'provider',
        t.provider,
        <input
          id={`${id}-provider`}
          value={get('provider')}
          onChange={(event) => props.onChange('provider', event.target.value.trim())}
          className={input}
        />,
      )}
    </fieldset>
  );
}
