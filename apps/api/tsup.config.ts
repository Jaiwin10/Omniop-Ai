import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/server.ts', 'src/rewrap-keys.ts', 'src/migrate.ts'],
  format: ['esm'],
  platform: 'node',
  target: 'node22',
  outDir: 'dist',
  clean: true,
  sourcemap: true,
  // Bundle only workspace packages (they ship TypeScript source). Every npm package stays
  // external and must be declared in this app's dependencies: bundling CommonJS packages
  // into ESM breaks their require() calls at runtime.
  noExternal: [/^@omniop\//],
  external: [/^(?!@omniop\/)[^./]/],
});
