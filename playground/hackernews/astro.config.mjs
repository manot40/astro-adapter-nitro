// @ts-check

import { defineConfig } from 'astro/config';
import nitro from 'astro-adapter-nitro';

// https://astro.build/config
export default defineConfig({
  output: 'server',
  adapter: nitro(),
});
