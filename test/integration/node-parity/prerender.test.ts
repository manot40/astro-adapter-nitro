// Ported from @astrojs/node test/prerender.test.ts.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { serveFixture } from '../helpers.ts';

type Served = Awaited<ReturnType<typeof serveFixture>>;

const h1 = async (res: Response) => (await res.text()).match(/<h1>(.*?)<\/h1>/)?.[1];

const variants = [
  {
    name: 'server with base',
    variant: 'with-base',
    base: '/some-base',
    inline: { output: 'server', base: '/some-base', redirects: { '/old-two': '/two' } },
    ssr: 'one',
    static: 'two',
  },
  {
    name: 'server without base',
    variant: 'without-base',
    base: '',
    inline: { output: 'server' },
    ssr: 'one',
    static: 'two',
  },
  {
    name: 'via integration',
    variant: 'via-integration',
    base: '',
    inline: {
      output: 'server',
      integrations: [
        {
          name: 'test',
          hooks: {
            'astro:route:setup': ({ route }: { route: { component: string; prerender?: boolean } }) => {
              if (route.component.endsWith('two.astro')) route.prerender = true;
            },
          },
        },
      ],
    },
    ssr: 'one',
    static: 'two',
  },
  {
    name: 'hybrid with base',
    variant: 'hybrid-with-base',
    base: '/some-base',
    inline: { output: 'static', base: '/some-base' },
    ssr: 'two',
    static: 'one',
  },
  {
    name: 'hybrid without base',
    variant: 'hybrid-without-base',
    base: '',
    inline: { output: 'static' },
    ssr: 'two',
    static: 'one',
  },
];

for (const v of variants) {
  describe(`Prerendering: ${v.name}`, () => {
    let s: Served;
    beforeAll(async () => {
      s = await serveFixture(
        'node/prerender',
        { ...v.inline, outDir: `./dist/${v.variant}/` },
        {},
        v.variant
      );
    });
    afterAll(() => s?.stop());

    const title = (page: string) => (page === 'one' ? 'One' : 'Two');

    test('Can render SSR route', async () => {
      const res = await s.fetch(`${v.base}/${v.ssr}`);
      expect(res.status).toBe(200);
      expect(await h1(res)).toBe(title(v.ssr));
    });

    test('Can render prerendered route', async () => {
      const res = await s.fetch(`${v.base}/${v.static}`);
      expect(res.status).toBe(200);
      expect(await h1(res)).toBe(title(v.static));
      expect(existsSync(join(s.root, `dist/${v.variant}/client/${v.static}/index.html`))).toBe(true);
    });

    test('Can render prerendered route with query params', async () => {
      for (const path of [`${v.base}/${v.static}?foo=bar`, `${v.base}/${v.static}/?foo=bar`]) {
        const res = await s.fetch(path);
        expect(res.status, path).toBe(200);
        expect(await h1(res)).toBe(title(v.static));
      }
    });

    if (v.variant === 'via-integration') return;

    test('Can render prerendered dynamic route', async () => {
      const res = await s.fetch(`${v.base}/dogs/rover`);
      expect(res.status).toBe(200);
      expect(await h1(res)).toBe('Good dog, rover!');
    });

    test('Can render 404 matching a prerendered dynamic route pattern', async () => {
      expect((await s.fetch(`${v.base}/dogs/unknown`)).status).toBe(404);
      expect((await s.fetch(`${v.base}/api/dogs/unknown`)).status).toBe(404);
    });

    if (v.variant === 'with-base') {
      test('Can render redirects alongside prerendered dynamic endpoints', async () => {
        expect((await s.fetch(`${v.base}/old-two`)).status).toBe(301);
      });
    }
  });
}
