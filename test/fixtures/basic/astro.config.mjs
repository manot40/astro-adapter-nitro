import { defineConfig } from 'astro/config';

export default defineConfig({
  output: 'server',
  trailingSlash: 'never',
  build: { inlineStylesheets: 'never' },
  security: { csp: true, allowedDomains: [{ hostname: 'example.com' }] },
});
