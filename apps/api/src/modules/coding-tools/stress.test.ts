import type { ResolvedField } from '@omniop/contracts';
import { describe, expect, it } from 'vitest';
import type { CatalogLookups } from '../chat/tools';
import { runStressTool, STRESS_TOOL } from './stress';

const field = (value: string, status: ResolvedField['status'] = 'agreed'): ResolvedField => ({
  value,
  status,
  stale: false,
  sources: [],
});
const lookups = (fields: Record<string, ResolvedField>) =>
  ({
    detail: async (provider: string) =>
      provider === 'acme'
        ? {
            model: {
              providerId: 'acme',
              providerName: 'Acme',
              modelKey: 'small',
              displayName: 'Small',
              fields,
            },
            history: [],
            openDisputes: [],
          }
        : null,
  }) as unknown as CatalogLookups;
const prices = { input_price: field('1'), output_price: field('10') };
const args = {
  provider: 'acme',
  model: 'small',
  requestsPerMonth: 10_000,
  inputTokensPerRequest: 1000,
  outputTokensPerRequest: 200,
};
type Result = {
  error?: string;
  perMonthUsd: Record<string, string>;
  whatPushesItUp: { cause: string }[];
  limitsToBuildIn: { limit: string; alreadyOn: boolean }[];
  note: string;
};
const run = async (extra: object = {}, fields: Record<string, ResolvedField> = prices) =>
  (await runStressTool(lookups(fields), { ...args, ...extra })) as Result;

describe('stress_test_cost', () => {
  it('starts from the exact cost and shows what an agent does to it', async () => {
    const plain = await run();
    // 10,000 × (1,000 × USD 1 + 200 × USD 10) per million.
    expect(plain.perMonthUsd.asPlanned).toBe('30.00');
    expect(plain.whatPushesItUp.map((d) => d.cause)).not.toContain(
      'more model calls to finish one use',
    );
    const agent = await run({ modelCallsPerRequest: { usual: 3, worst: 10 } });
    expect(Number(agent.perMonthUsd.normalMonth)).toBeGreaterThan(
      Number(plain.perMonthUsd.normalMonth),
    );
    expect(agent.whatPushesItUp[0]?.cause).toBe('more model calls to finish one use');
    expect(agent.limitsToBuildIn.map((l) => l.limit)).toContain('maxSteps');
    expect(agent.note).toMatch(/not a measurement/);
  });

  it('keeps limits that are already built in', async () => {
    const result = await run({ modelCallsPerRequest: 5, limits: { maxSteps: 2 } });
    expect(result.limitsToBuildIn.find((l) => l.limit === 'maxSteps')?.alreadyOn).toBe(true);
  });

  it('suggests caching only when the catalogue lists a cached price it can trust', async () => {
    const names = async (fields: Record<string, ResolvedField>) =>
      (await run({}, { ...prices, ...fields })).limitsToBuildIn.map((l) => l.limit);
    expect(await names({ cache_read_price: field('0.1') })).toContain('cachePercent');
    expect(await names({ cache_read_price: field('0.1', 'disputed') })).not.toContain(
      'cachePercent',
    );
    expect(await names({})).not.toContain('cachePercent');
  });

  it('refuses prices it cannot trust and arguments that make no sense', async () => {
    expect((await run({}, { ...prices, input_price: field('1', 'disputed') })).error).toMatch(
      /disputed/,
    );
    expect((await run({ provider: 'nobody' })).error).toMatch(/No such model/);
    expect((await run({ requestsPerMonth: -1 })).error).toMatch(/requestsPerMonth/);
    expect((await run({ redoPercent: 100 })).error).toMatch(/out of range/);
    expect((await run({ redoPercent: { usual: 9, worst: 1 } })).error).toMatch(/out of range/);
    expect((await run({ surprise: true })).error).toMatch(/not valid/);
  });

  it('describes itself within what it accepts', () => {
    const { properties, required } = STRESS_TOOL.parameters as {
      properties: Record<string, unknown>;
      required: string[];
    };
    expect(Object.keys(properties)).toEqual(expect.arrayContaining(required));
  });
});
