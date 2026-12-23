'use client';

import type { Catalogue, Report, SourceFile } from '@omniop/archcompiler';
import {
  type BlueprintOption,
  FIND_MODELS_MAX,
  FoundModels,
  type TwinGuards,
} from '@omniop/contracts';
import { useEffect, useId, useRef, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { en } from '../../lib/i18n/en';
import { Everywhere } from './everywhere';
import { type Chosen, fromDrop, fromInput } from './files';
import { CheckReport } from './report';

/** The checker and its parsers are only downloaded when somebody checks something. */
export type Engine = typeof import('@omniop/archcompiler');
const load = (): Promise<Engine> => import('@omniop/archcompiler');

/** The option and limits to hold the code against. */
export type Against = {
  title: string;
  option: BlueprintOption;
  /** Asked for at each check, so limits saved a moment ago count. */
  guards: () => Promise<TwinGuards>;
};
export type Checked = { engine: Engine; files: SourceFile[]; report: Report };

const button =
  'inline-flex min-h-11 cursor-pointer items-center rounded-full border border-line-strong px-5 text-sm hover:bg-raised focus-within:outline-2 focus-within:outline-focus focus-within:outline-offset-2';

/** Only model names are sent. `null` when they could not be looked up. */
async function lookUp(names: string[]): Promise<Catalogue | null> {
  const found: Catalogue = {};
  for (let i = 0; i < names.length; i += FIND_MODELS_MAX) {
    const query = new URLSearchParams(
      names.slice(i, i + FIND_MODELS_MAX).map((n): [string, string] => ['name', n]),
    );
    const result = await apiRequest(`/v1/models/find?${query}`, {}, FoundModels);
    if (!result.ok) return null;
    Object.assign(found, result.data.models);
  }
  return found;
}

/**
 * ArchCompiler in the browser: reads code on the person's own computer and holds it against the
 * plan. The code is never sent anywhere and is gone when the page is closed.
 */
export function CodeCheck({ against = null }: { against?: Against | null }) {
  const t = en.check;
  const id = useId();
  const [busy, setBusy] = useState(0);
  const [problem, setProblem] = useState('');
  const [checked, setChecked] = useState<Checked | null>(null);
  const [over, setOver] = useState(false);
  const [pasted, setPasted] = useState('');
  const [language, setLanguage] = useState('ts');
  const result = useRef<HTMLDivElement>(null);
  const latest = useRef(0);

  useEffect(() => {
    if (checked) result.current?.querySelector('h3')?.focus();
  }, [checked]);

  async function check(files: SourceFile[], skipped: string[], engine: Engine) {
    const run = ++latest.current;
    setProblem('');
    setBusy(files.length);
    // Let the page say so before the work starts.
    await new Promise((done) => setTimeout(done, 30));
    const own = files.find((f) => /(^|\/)omniop-decision\.json$/.test(f.path));
    const project = engine.readProject(files, skipped);
    const names = engine.modelNames(project);
    const [catalogue, guards] = await Promise.all([
      names.length > 0 ? lookUp(names) : {},
      against?.guards(),
    ]);
    if (run !== latest.current) return;
    const report = engine.review(project, {
      plan: against
        ? engine.planOf(against.title, against.option, guards)
        : own
          ? engine.readPlan(own.text)
          : null,
      catalogue,
      today: new Date().toISOString().slice(0, 10),
    });
    setBusy(0);
    setChecked({ engine, files, report });
  }

  async function choose(find: (engine: Engine) => Chosen[] | Promise<Chosen[]>) {
    try {
      const engine = await load();
      const { worthReading, isLocalSettings, LIMITS } = engine;
      const wanted = (await find(engine)).filter(
        (c) => worthReading(c.path) && !isLocalSettings(c.path),
      );
      const read = wanted.filter((c, i) => c.file.size <= LIMITS.bytes && i < LIMITS.files);
      const skipped = wanted.filter((c) => !read.includes(c)).map((c) => c.path);
      if (read.length === 0) return setProblem(t.nothingToRead);
      const files = await Promise.all(
        read.map(async (c) => ({ path: c.path, text: await c.file.text() })),
      );
      await check(files, skipped, engine);
    } catch {
      setBusy(0);
      setProblem(t.failed);
    }
  }

  return (
    <div className="space-y-6">
      {/* biome-ignore lint/a11y/noStaticElementInteractions: dropping is an extra; the buttons inside do the same */}
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => {
          event.preventDefault();
          setOver(false);
          // The browser empties the dropped data after this event, so it is read at once.
          const dropped = fromDrop(
            event.dataTransfer,
            (path) => !/node_modules|\.git\//.test(path),
          );
          void choose(() => dropped);
        }}
        className={`rounded-xl border border-dashed p-5 text-center sm:p-8 ${
          over ? 'border-accent bg-raised' : 'border-line-strong'
        }`}
      >
        <p>{t.drop}</p>
        <div className="mt-4 flex flex-wrap justify-center gap-3">
          <label className={button}>
            <input
              type="file"
              multiple
              className="sr-only"
              onChange={(event) => {
                const chosen = fromInput(event.target.files);
                event.target.value = '';
                if (chosen.length > 0) void choose(() => chosen);
              }}
            />
            {t.chooseFiles}
          </label>
          <label className={`${button} max-sm:hidden`}>
            <input
              type="file"
              className="sr-only"
              {...{ webkitdirectory: '' }}
              onChange={(event) => {
                const chosen = fromInput(event.target.files);
                event.target.value = '';
                if (chosen.length > 0) void choose(() => chosen);
              }}
            />
            {t.chooseFolder}
          </label>
        </div>
        <p className="mt-4 text-muted text-sm">{t.privacy}</p>
      </div>

      <details>
        <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm underline underline-offset-4">
          {t.paste}
        </summary>
        <form
          className="space-y-3 pt-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (!pasted.trim()) return;
            void load().then(
              (engine) =>
                check([{ path: `${t.pastedName}.${language}`, text: pasted }], [], engine),
              () => setProblem(t.failed),
            );
          }}
        >
          <div className="max-w-xs">
            <label htmlFor={`${id}-language`} className="mb-1 block text-sm">
              {t.language}
            </label>
            <select
              id={`${id}-language`}
              value={language}
              onChange={(event) => setLanguage(event.target.value)}
              className="block min-h-11 w-full rounded-xl border border-line-strong bg-surface px-3 py-2"
            >
              <option value="ts">TypeScript</option>
              <option value="js">JavaScript</option>
              <option value="py">Python</option>
            </select>
          </div>
          <div>
            <label htmlFor={`${id}-code`} className="mb-1 block text-sm">
              {t.code}
            </label>
            <textarea
              id={`${id}-code`}
              value={pasted}
              onChange={(event) => setPasted(event.target.value)}
              rows={10}
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              className="block w-full rounded-xl border border-line-strong bg-surface px-3 py-2 font-mono text-sm focus-visible:border-focus"
            />
          </div>
          <button
            type="submit"
            className="inline-flex min-h-11 items-center rounded-full bg-accent px-5 font-medium text-on-accent"
          >
            {t.checkPasted}
          </button>
        </form>
      </details>

      <p role="status" className={busy || problem ? 'text-sm' : 'sr-only'}>
        {busy > 0 ? t.reading(busy) : problem}
      </p>
      {checked && busy === 0 ? (
        <div ref={result}>
          <CheckReport checked={checked} />
        </div>
      ) : null}
      <Everywhere withPlan={against !== null} />
    </div>
  );
}
