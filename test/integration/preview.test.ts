import { expect, test } from 'vitest';
import { preview } from 'astro';
import createIntegration from '../../dist/index.mjs';
import { buildFixture, freePort } from './helpers.ts';

test('astro preview serves the Nitro output', async () => {
  const { root } = await buildFixture('basic', {}, 'preview');
  const port = await freePort();
  const server = await preview({
    root,
    outDir: './dist/preview/',
    server: { port, host: '127.0.0.1', headers: { 'x-test': '1' } },
    logLevel: 'warn',
    adapter: createIntegration(),
  } as any);
  try {
    const url = `http://127.0.0.1:${port}`;
    const about = await fetch(`${url}/about`);
    expect(about.status).toBe(200);
    expect(await about.text()).toContain('about page');
    expect((await fetch(`${url}/ssr`)).status).toBe(200);
    expect(about.headers.get('x-test')).toBe('1');
    const redirect = await fetch(`${url}/about/?a=1`, { redirect: 'manual' });
    expect(redirect.status).toBe(301);
    expect(redirect.headers.get('location')).toBe('/about?a=1');
  } finally {
    await expect(server.stop()).resolves.toBeUndefined();
  }
});
