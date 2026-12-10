// Ported from @astrojs/node test/prerender-404-500.test.ts.
// prerendered-error-page-fetch.test.ts checks that error pages are not fetched over
// HTTP; here they come from the Nitro bundle (see test/unit/error-pages.test.ts).
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { serveFixture } from '../helpers.ts';

type Served = Awaited<ReturnType<typeof serveFixture>>;

const variants = [
  {
    name: 'server with base',
    variant: 'server-with-base',
    base: '/some-base',
    inline: { output: 'server', base: '/some-base', site: 'https://test.dev/' },
  },
  {
    name: 'server without base',
    variant: 'server-without-base',
    base: '',
    inline: { output: 'server', site: 'https://test.info/' },
  },
  {
    name: 'hybrid with base',
    variant: 'hybrid-with-base',
    base: '/some-base',
    inline: { output: 'static', base: '/some-base', site: 'https://test.com/' },
  },
  {
    name: 'hybrid without base',
    variant: 'hybrid-without-base',
    base: '',
    inline: { output: 'static', site: 'https://test.net/' },
  },
];

const bodyText = (html: string) =>
  (html.match(/<body[^>]*>([\s\S]*?)<\/body>/)?.[1] ?? html).replace(/<[^>]+>/g, '').trim();

for (const v of variants) {
  describe(`Prerender 404/500: ${v.name}`, () => {
    let s: Served;
    beforeAll(async () => {
      s = await serveFixture(
        'node/prerender-404-500',
        { ...v.inline, outDir: `./dist/${v.variant}/` },
        {},
        v.variant
      );
    });
    afterAll(() => s?.stop());

    test('Can render SSR route', async () => {
      const res = await s.fetch(`${v.base}/static`);
      expect(res.status).toBe(200);
      expect(await res.text()).toContain('<h1>Hello world!</h1>');
    });

    test('Can handle prerendered 404', async () => {
      const htmls: string[] = [];
      for (let i = 0; i < 3; i++) {
        const res = await s.fetch(`${v.base}/missing`);
        expect(res.status).toBe(404);
        htmls.push(await res.text());
      }
      expect(htmls[0]).toBe(htmls[1]);
      expect(htmls[1]).toBe(htmls[2]);
      expect(bodyText(htmls[0]!)).toBe('Page does not exist');
    });

    if (v.variant !== 'server-with-base') return;

    test('Can handle prerendered 500 called indirectly', async () => {
      const htmls: string[] = [];
      for (let i = 0; i < 3; i++) {
        const res = await s.fetch(`${v.base}/fivehundred`);
        expect(res.status).toBe(500);
        htmls.push(await res.text());
      }
      expect(htmls[0]).toContain('Something went wrong');
      expect(htmls[0]).toBe(htmls[1]);
      expect(htmls[1]).toBe(htmls[2]);
    });

    test('prerendered 500 page includes expected styles', async () => {
      const html = await (await s.fetch(`${v.base}/fivehundred`)).text();
      expect(html.match(/<style/g)).toHaveLength(1);
    });
  });
}
