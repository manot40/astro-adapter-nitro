// Ported from @astrojs/node test/trailing-slash.test.ts.
// Difference: with a `base`, @astrojs/node also serves the index at `/` (outside the
// base); this adapter renders Astro's 404 there, so the base route is requested at
// the base itself.
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { rawRequest, serveFixture } from '../helpers.ts';

type Served = Awaited<ReturnType<typeof serveFixture>>;
const h1 = async (res: Response) => (await res.text()).match(/<h1[^>]*>(.*?)<\/h1>/)?.[1];
const location = (head: string) => /^location:(.*)$/im.exec(head)?.[1]?.trim();

function setup(trailingSlash: string, base: string) {
  const variant = `${trailingSlash}-${base ? 'with' : 'without'}-base`;
  const ctx = { s: undefined as unknown as Served };
  beforeAll(async () => {
    ctx.s = await serveFixture(
      'node/trailing-slash',
      { output: 'static', trailingSlash, outDir: `./dist/${variant}/`, ...(base ? { base } : { base: '/' }) },
      {},
      variant
    );
  });
  afterAll(() => ctx.s?.stop());
  return ctx;
}

for (const base of ['/some-base', '']) {
  describe(`Always ${base ? 'with' : 'without'} base`, () => {
    const ctx = setup('always', base);

    test('Can render prerendered base route', async () => {
      const res = await ctx.s.fetch(`${base}/`);
      expect(res.status).toBe(200);
      expect(await h1(res)).toBe('Index');
    });
    test('Can render prerendered route with redirect', async () => {
      const res = await ctx.s.fetch(`${base}/one`);
      expect(res.status).toBe(301);
      expect(res.headers.get('location')).toBe(`${base}/one/`);
    });
    test('Can render prerendered route with redirect and query params', async () => {
      const res = await ctx.s.fetch(`${base}/one?foo=bar`);
      expect(res.status).toBe(301);
      expect(res.headers.get('location')).toBe(`${base}/one/?foo=bar`);
    });
    test('Preserves query string containing a second ? in redirect', async () => {
      const res = await rawRequest(ctx.s.url, `${base}/one?redirect=/x?y=1&z=2`);
      expect(res.statusLine).toMatch(/301/);
      expect(location(res.head)).toBe(`${base}/one/?redirect=/x?y=1&z=2`);
    });
    test('Can render prerendered route with query params', async () => {
      const res = await ctx.s.fetch(`${base}/one/?foo=bar`);
      expect(res.status).toBe(200);
      expect(await h1(res)).toBe('One');
    });
    test('Does not add trailing slash to subresource urls', async () => {
      const res = await ctx.s.fetch(`${base}/one.css`);
      expect(res.status).toBe(200);
      expect(await res.text()).toBe('h1 { color: red; }\n');
    });
    test('Does not redirect requests for static assets with unusual filenames', async () => {
      const html = await (await ctx.s.fetch(`${base}/`)).text();
      const font = html.match(/[^"'(\s]*\/_astro\/bitgeneva12[^"')\s]*\.woff2/)?.[0];
      expect(font).toBeDefined();
      expect((await ctx.s.fetch(font!)).status).toBe(200);
    });
    if (base) {
      test('Path outside the base renders 404 (differs from @astrojs/node)', async () => {
        expect((await ctx.s.fetch('/')).status).toBe(404);
      });
    }
  });
}

describe('Always without automatic output', () => {
  let s: Served;
  beforeAll(async () => {
    s = await serveFixture(
      'node/trailing-slash',
      { trailingSlash: 'always', base: '/', outDir: './dist/always-auto/' },
      {},
      'always-auto'
    );
  });
  afterAll(() => s?.stop());

  test('Should return 404 when trying to serve a page with an internal path added to the URL', async () => {
    // Astro may first add the trailing slash; like the original, follow redirects.
    for (const path of [
      '//astro.build/press',
      '/foo//astro.build/press',
      '//example.com/es//astro.build',
      '//example.com/es//astro.build/press',
    ]) {
      const res = await fetch(`${s.url}${path}`);
      expect(res.status, path).toBe(404);
    }
  });
  test('Does not append a trailing slash to a backslash-prefixed path', async () => {
    // h3 answers 400 for this path before routing; @astrojs/node answers 404. Neither redirects.
    const raw = await rawRequest(s.url, '/\\example.com/press');
    expect(raw.statusLine).toMatch(/400|404/);
    expect(/^location:/im.test(raw.head)).toBe(false);
  });
});

for (const base of ['/some-base', '']) {
  describe(`Never ${base ? 'with' : 'without'} base`, () => {
    const ctx = setup('never', base);

    test('Can render prerendered base route', async () => {
      const res = await ctx.s.fetch(base || '/');
      expect(res.status).toBe(200);
      expect(await h1(res)).toBe('Index');
    });
    test('Can render prerendered route with redirect', async () => {
      const res = await ctx.s.fetch(`${base}/one/`);
      expect(res.status).toBe(301);
      expect(res.headers.get('location')).toBe(`${base}/one`);
    });
    test('Can render prerendered route with redirect and query params', async () => {
      const res = await ctx.s.fetch(`${base}/one/?foo=bar`);
      expect(res.status).toBe(301);
      expect(res.headers.get('location')).toBe(`${base}/one?foo=bar`);
    });
    test('Preserves query string containing a second ? in redirect', async () => {
      const res = await rawRequest(ctx.s.url, `${base}/one/?redirect=/x?y=1&z=2`);
      expect(res.statusLine).toMatch(/301/);
      expect(location(res.head)).toBe(`${base}/one?redirect=/x?y=1&z=2`);
    });
    test('Can render prerendered route with query params', async () => {
      const res = await ctx.s.fetch(`${base}/one?foo=bar`);
      expect(res.status).toBe(200);
      expect(await h1(res)).toBe('One');
    });
    if (base) return;
    test('Can render prerendered non-ASCII route without trailing slash', async () => {
      const res = await ctx.s.fetch(`/${encodeURI('สวัสดี')}`);
      expect(res.status).toBe(200);
      expect(await h1(res)).toBe('สวัสดี');
    });
    test('Redirects prerendered non-ASCII route with trailing slash', async () => {
      const res = await ctx.s.fetch(`/${encodeURI('สวัสดี')}/`);
      expect(res.status).toBe(301);
      expect(res.headers.get('location')).toBe(`/${encodeURI('สวัสดี')}`);
    });
    test('Does not redirect a path that begins with // to a scheme-relative URL', async () => {
      const raw = await rawRequest(ctx.s.url, '//one/');
      expect(location(raw.head)?.startsWith('//') ?? false).toBe(false);
    });
    test('Does not strip a trailing slash from a backslash-prefixed path', async () => {
      const raw = await rawRequest(ctx.s.url, '/\\one/');
      expect(location(raw.head)?.startsWith('/\\') ?? false).toBe(false);
    });
  });
}

for (const base of ['/some-base', '']) {
  describe(`Ignore ${base ? 'with' : 'without'} base`, () => {
    const ctx = setup('ignore', base);

    test('Can render prerendered base route', async () => {
      const res = await ctx.s.fetch(`${base}/`);
      expect(res.status).toBe(200);
      expect(await h1(res)).toBe('Index');
    });
    for (const path of ['/one/', '/one', '/one/?foo=bar', '/one?foo=bar']) {
      test(`Can render prerendered route ${path}`, async () => {
        const res = await ctx.s.fetch(`${base}${path}`);
        expect(res.status).toBe(200);
        expect(await h1(res)).toBe('One');
      });
    }
  });
}
