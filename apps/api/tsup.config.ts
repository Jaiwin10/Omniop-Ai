import { defineConfig } from 'tsup';

export default defineConfig([
  {
    entry: ['src/server.ts', 'src/rewrap-keys.ts', 'src/migrate.ts'],
    format: ['esm'],
    platform: 'node',
    target: 'node22',
    outDir: 'dist',
    clean: ['!download/**'],
    sourcemap: true,
    // Bundle only workspace packages (they ship TypeScript source). Every npm package stays
    // external and must be declared in this app's dependencies: bundling CommonJS packages
    // into ESM breaks their require() calls at runtime.
    noExternal: [/^@omniop\//],
    external: [/^(?!@omniop\/)[^./]/],
  },
  {
    // The code check people download: one file with everything inside, for any Node 20 or newer.
    // Not in `dist` itself, which the build above empties.
    entry: { 'omniop-check': '../../packages/archcompiler/src/cli.ts' },
    format: ['esm'],
    platform: 'node',
    target: 'node20',
    outDir: 'dist/download',
    minify: true,
    noExternal: [/.*/],
    outExtension: () => ({ js: '.mjs' }),
  },
]);
