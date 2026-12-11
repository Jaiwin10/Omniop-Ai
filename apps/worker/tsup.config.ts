import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.ts', 'src/predeploy.ts', 'src/refresh.ts'],
  format: ['esm'],
  platform: 'node',
  target: 'node22',
  outDir: 'dist',
  clean: true,
  sourcemap: true,
  // Bundle only workspace packages; npm packages stay external (see apps/api/tsup.config.ts).
  noExternal: [/^@omniop\//],
  external: [/^(?!@omniop\/)[^./]/],
});
