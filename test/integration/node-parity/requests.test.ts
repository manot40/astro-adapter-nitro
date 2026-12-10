// Ported from @astrojs/node test/aborted-request.test.ts (which also covers a custom
// `src/fetch.ts` handler) and assets.test.ts.
import { connect } from 'node:net';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { serveFixture } from '../helpers.ts';

type Served = Awaited<ReturnType<typeof serveFixture>>;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('aborted requests', () => {
  let s: Served;
  beforeAll(async () => {
    s = await serveFixture('node/aborted-request', { output: 'server', logLevel: 'info' });
  });
  afterAll(() => s?.stop());

  test('does not report an interrupted request body as an unhandled rejection', async () => {
    const start = s.output().length;
    const { port } = new URL(s.url);
    const socket = connect(Number(port), '127.0.0.1');
    await new Promise<void>((resolve) => socket.once('connect', () => resolve()));
    socket.write(
      `POST / HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nContent-Type: application/json\r\nContent-Length: 1000000\r\nConnection: close\r\n\r\n{"partial":`
    );
    for (let i = 0; i < 100 && !s.output().slice(start).includes('reading-json-body'); i++) await wait(50);
    expect(s.output().slice(start)).toContain('reading-json-body');
    socket.destroy();
    await wait(500);
    expect(s.output().slice(start)).not.toMatch(/ECONNRESET|Unhandled rejection/);
    const res = await s.fetch('/');
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('ok');
  });
});

describe('Assets', () => {
  let s: Served;
  beforeAll(async () => {
    s = await serveFixture(
      'node/image',
      { output: 'server', vite: { build: { assetsInlineLimit: 0 } }, outDir: './dist/assets/' },
      {},
      'assets'
    );
  });
  afterAll(() => s?.stop());

  test('Malformed If-Match header does not get immutable cache headers', async () => {
    const html = await (await s.fetch('/text-file')).text();
    const file = html.match(/<a href="([^"]+)"/)?.[1];
    expect(file).toBeDefined();
    const ok = await s.fetch(file!);
    expect(ok.headers.get('cache-control')).toContain('immutable');
    const res = await s.fetch(file!, { headers: { 'if-match': 'xxx' } });
    expect(res.status).not.toBe(500);
    if (res.status !== 200)
      expect(res.headers.get('cache-control')).not.toBe('public, max-age=31536000, immutable');
  });
});
