import { defineConfig } from 'astro/config';
import nitro from 'astro-adapter-nitro';

export default defineConfig({
  output: 'server',
  adapter: nitro({ nitroConfig: { serverDir: './server' } }),
});
