import { defineConfig } from 'astro/config';

export default defineConfig({
  output: 'server',
  base: '/docs',
  trailingSlash: 'never',
  build: { format: 'file' },
});
