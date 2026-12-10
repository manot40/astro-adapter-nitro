// Ported from @astrojs/node test/build-format-file.test.ts, well-known-locations.test.ts
// and redirects.test.ts.
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { rawRequest, serveFixture } from '../helpers.ts';

type Served = Awaited<ReturnType<typeof serveFixture>>;
const h1 = async (res: Response) => (await res.text()).match(/<h1[^>]*>(.*?)<\/h1>/)?.[1];

for (const format of ['file', 'preserve'] as const) {
  describe(`build.format: ${format}`, () => {
    let s: Served;
    const variant = `build-format-${format}`;
    beforeAll(async () => {
      s = await serveFixture(
        'node/prerender',
        { output: 'server', build: { format }, outDir: `./dist/${variant}/` },
        {},
        variant
      );
    });
    afterAll(() => s?.stop());

    test('Can render SSR route', async () => {
      const res = await s.fetch('/one');
      expect(res.status).toBe(200);
      expect(await h1(res)).toBe('One');
    });
    test('Can render prerendered route with clean URL', async () => {
      const res = await s.fetch('/two');
      expect(res.status).toBe(200);
      expect(await h1(res)).toBe('Two');
    });
    if (format === 'file') {
      test('Can render prerendered route with explicit .html extension', async () => {
        const res = await s.fetch('/two.html');
        expect(res.status).toBe(200);
        expect(await h1(res)).toBe('Two');
      });
      test('Outputs pages as .html files, not directories', () => {
        expect(existsSync(join(s.root, `dist/${variant}/client/two.html`))).toBe(true);
      });
    }
  });
}

describe('well-known locations', () => {
  let s: Served;
  beforeAll(async () => {
    s = await serveFixture('node/well-known-locations', { output: 'server' });
  });
  afterAll(() => s?.stop());

  test('can load a valid well-known URI', async () => {
    const res = await s.fetch('/.well-known/apple-app-site-association');
    expect(res.status).toBe(200);
    expect((await res.json()).applinks).toBeDefined();
  });
  test('cannot load a dot folder that is not a well-known URI', async () => {
    expect((await s.fetch('/.hidden/file.json')).status).toBe(404);
    expect((await s.fetch('/.hidden-file')).status).toBe(404);
  });
  test('denies dotfile access via .well-known/../ traversal', async () => {
    for (const path of ['/.well-known/../.hidden-file', '/.well-known/../.hidden/file.json']) {
      const res = await rawRequest(s.url, path);
      expect(res.statusLine, path).not.toMatch(/ 200 /);
    }
  });
});

describe('Redirects', () => {
  let s: Served;
  beforeAll(async () => {
    s = await serveFixture('node/redirects', { output: 'server' });
  });
  afterAll(() => s?.stop());

  const cases: Array<[string, number, string]> = [
    ['/old-page', 301, '/new-page'],
    ['/old-page-301', 301, '/new-page-301'],
    ['/old-page-302', 302, '/new-page-302'],
    ['/dynamic/test-slug', 301, '/pages/test-slug'],
    ['/spread/some/nested/path', 301, '/content/some/nested/path'],
    ['/external', 301, 'https://example.com/'],
  ];
  for (const [from, status, to] of cases) {
    test(`${from} → ${to}`, async () => {
      const res = await s.fetch(from);
      expect(res.status).toBe(status);
      expect(res.headers.get('location')).toBe(to);
    });
  }
});
