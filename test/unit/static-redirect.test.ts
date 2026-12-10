import { expect, test } from 'vitest';
import { resolveStaticRedirect } from '../../src/runtime/static-redirect.ts';
import type { StaticRedirectData } from '../../src/build/stage.ts';

const data = (over: Partial<StaticRedirectData> = {}): StaticRedirectData => ({
  base: '/',
  trailingSlash: 'never',
  buildFormat: 'directory',
  pages: ['/', '/about', '/blog/post'],
  ...over,
});

test('never strips the slash and keeps the query', () => {
  expect(resolveStaticRedirect('GET', '/about/', '?a=1', data())).toBe('/about?a=1');
  expect(resolveStaticRedirect('HEAD', '/blog/post/', '', data())).toBe('/blog/post');
});

test('always adds the slash', () => {
  expect(resolveStaticRedirect('GET', '/about', '', data({ trailingSlash: 'always' }))).toBe('/about/');
  expect(
    resolveStaticRedirect('GET', '/about', '?x', data({ trailingSlash: 'always', buildFormat: 'file' }))
  ).toBe('/about/?x');
});

test('base is kept', () => {
  const d = data({ base: '/docs' });
  expect(resolveStaticRedirect('GET', '/docs/about/', '', d)).toBe('/docs/about');
  expect(resolveStaticRedirect('GET', '/docs/', '', d)).toBe('/docs');
  expect(resolveStaticRedirect('GET', '/docs', '', data({ base: '/docs', trailingSlash: 'always' }))).toBe(
    '/docs/'
  );
  expect(resolveStaticRedirect('GET', '/docs', '', d)).toBeUndefined();
  expect(
    resolveStaticRedirect('GET', '/docs/', '', data({ base: '/docs', trailingSlash: 'always' }))
  ).toBeUndefined();
  expect(resolveStaticRedirect('GET', '/about/', '', d)).toBeUndefined();
  expect(resolveStaticRedirect('GET', '/docsabout/', '', d)).toBeUndefined();
});

test('ignores SSR paths, POST, root, scheme-relative and ignore mode', () => {
  expect(resolveStaticRedirect('GET', '/ssr/', '', data())).toBeUndefined();
  expect(resolveStaticRedirect('POST', '/about/', '', data())).toBeUndefined();
  expect(resolveStaticRedirect('GET', '/', '', data())).toBeUndefined();
  expect(resolveStaticRedirect('GET', '/', '', data({ trailingSlash: 'always' }))).toBeUndefined();
  expect(resolveStaticRedirect('GET', '//about/', '', data())).toBeUndefined();
  expect(resolveStaticRedirect('GET', '/\\about/', '', data())).toBeUndefined();
  expect(resolveStaticRedirect('GET', '/about/', '', data({ trailingSlash: 'ignore' }))).toBeUndefined();
  expect(resolveStaticRedirect('GET', '/about', '', data())).toBeUndefined();
  expect(resolveStaticRedirect('GET', '/about/', '', data({ trailingSlash: 'always' }))).toBeUndefined();
});

test('matches encoded page paths', () => {
  expect(resolveStaticRedirect('GET', '/caf%C3%A9/', '', data({ pages: ['/café'] }))).toBe('/caf%C3%A9');
  expect(resolveStaticRedirect('GET', '/%E0%A4%A/', '', data())).toBeUndefined();
});
