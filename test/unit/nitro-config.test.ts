import { expect, test } from 'vitest';
import { createNitroConfig, type AstroBuildContext } from '../../src/build/nitro-config.ts';
import { resolveOptions } from '../../src/options.ts';

const ctx = (over: Partial<AstroBuildContext> = {}): AstroBuildContext => ({
  root: '/site',
  base: '/',
  serverEntry: '/site/dist/server/entry.mjs',
  clientDir: '/site/dist/client',
  nitroPlugin: '/pkg/dist/runtime/nitro-plugin.mjs',
  assetsDir: '_astro',
  staticHeaders: [],
  ...over,
});

test('sets serverEntry, preset and rootDir', () => {
  const config = createNitroConfig(resolveOptions({ nitroConfig: { preset: 'node-middleware' } }), ctx());
  expect(config.serverEntry).toEqual({ handler: '/site/dist/server/entry.mjs' });
  expect(config.preset).toBe('node-middleware');
  expect(config.rootDir).toBe('/site');
  expect(config.dev).toBe(false);
});

test('serves /_astro immutable under base', () => {
  const config = createNitroConfig(resolveOptions({}), ctx({ base: '/docs' }));
  expect(config.publicAssets?.[0]).toEqual({
    dir: '/site/dist/client',
    baseURL: '/docs',
    fallthrough: true,
    ignore: ['**/.!(well-known)', '**/.!(well-known)/**'],
  });
  expect(config.publicAssets?.[1]).toEqual({
    dir: '/site/dist/client/_astro',
    baseURL: '/docs/_astro',
    maxAge: 31536000,
  });
});

test('maps static CSP headers to route rules', () => {
  const config = createNitroConfig(
    resolveOptions({}),
    ctx({
      staticHeaders: [
        { pathname: '/about', headers: [{ key: 'Content-Security-Policy', value: "default-src 'self'" }] },
      ],
    })
  );
  expect((config.routeRules?.['/about'] as any).headers['Content-Security-Policy']).toBe(
    "default-src 'self'"
  );
});

test('CSP rules cover the base and .html file paths', () => {
  const headers = [{ key: 'Content-Security-Policy', value: 'x' }];
  const config = createNitroConfig(
    resolveOptions({}),
    ctx({
      base: '/docs/',
      staticHeaders: [
        { pathname: '/', headers },
        { pathname: '/blog/', headers },
      ],
    })
  );
  expect(Object.keys(config.routeRules ?? {}).sort()).toEqual(
    ['/docs', '/docs/index.html', '/docs/blog', '/docs/blog/index.html', '/docs/blog.html'].sort()
  );
});

test('user nitro options merge but cannot drop adapter entries', () => {
  const config = createNitroConfig(
    resolveOptions({ nitroConfig: { traceDeps: ['strtok3*'], serverEntry: false, plugins: ['./x.ts'] } }),
    ctx()
  );
  expect(config.traceDeps).toEqual(['strtok3*']);
  expect(config.serverEntry).toEqual({ handler: '/site/dist/server/entry.mjs' });
  expect(config.plugins).toEqual(['/pkg/dist/runtime/nitro-plugin.mjs', './x.ts']);
});

test('user route rules merge with header rules', () => {
  const config = createNitroConfig(
    resolveOptions({
      nitroConfig: { routeRules: { '/about': { cache: { maxAge: 60 } }, '/x': { redirect: '/y' } } },
    }),
    ctx({
      staticHeaders: [{ pathname: '/about', headers: [{ key: 'Content-Security-Policy', value: 'a' }] }],
    })
  );
  expect(config.routeRules?.['/about']).toEqual({
    cache: { maxAge: 60 },
    headers: { 'Content-Security-Policy': 'a' },
  });
  expect(config.routeRules?.['/x']).toEqual({ redirect: '/y' });
});

test('immutable caching follows build.assets', () => {
  const config = createNitroConfig(resolveOptions({}), ctx({ assetsDir: 'static' }));
  expect(config.publicAssets?.[1]).toMatchObject({
    dir: '/site/dist/client/static',
    baseURL: '/static',
    maxAge: 31536000,
  });
});

test('no redirect plugin when the preset serves no static files', () => {
  expect(
    createNitroConfig(resolveOptions({ nitroConfig: { preset: 'node-middleware' } }), ctx()).plugins
  ).toEqual([]);
  expect(createNitroConfig(resolveOptions({ nitroConfig: { serveStatic: false } }), ctx()).plugins).toEqual(
    []
  );
});
