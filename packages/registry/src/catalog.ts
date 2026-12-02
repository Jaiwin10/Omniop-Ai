import type { ParseResult } from './fields';
import { parseLiteLlm } from './sources/litellm';
import { parseModelsDev } from './sources/models-dev';

export type SourceInfo = {
  id: string;
  name: string;
  url: string;
  licence: string;
  kind: 'catalog' | 'manual';
};

export type CatalogSource = SourceInfo & { kind: 'catalog'; parse: (json: unknown) => ParseResult };

/** Where registry facts come from. Both catalogs are MIT-licensed. */
export const CATALOG_SOURCES: readonly CatalogSource[] = [
  {
    id: 'models-dev',
    name: 'models.dev',
    url: 'https://models.dev/api.json',
    licence: 'MIT',
    kind: 'catalog',
    parse: parseModelsDev,
  },
  {
    id: 'litellm',
    name: 'LiteLLM model prices',
    url: 'https://raw.githubusercontent.com/BerriAI/litellm/main/model_prices_and_context_window.json',
    licence: 'MIT',
    kind: 'catalog',
    parse: parseLiteLlm,
  },
];

/** Values an admin checked against an official page. */
export const ADMIN_SOURCE: SourceInfo = {
  id: 'admin',
  name: 'Verified by Omniop',
  url: 'https://omniop.invalid/verified',
  licence: 'Omniop',
  kind: 'manual',
};
