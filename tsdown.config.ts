import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: ['src/index.ts', 'src/preview.ts', 'src/runtime/server.ts', 'src/runtime/nitro-plugin.ts'],
  format: 'esm',
  platform: 'node',
  dts: { entry: ['src/index.ts'] },
  external: [/^astro(\/|$)/, /^nitro(\/|$)/, /^virtual:/, /^#astro-adapter-nitro\//, /^srvx(\/|$)/],
});
