// Ported from @astrojs/node test/api-route.test.ts, bad-urls.test.ts, encoded.test.ts.
import crypto from 'node:crypto';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { rawGet, serveFixture } from '../helpers.ts';

type Served = Awaited<ReturnType<typeof serveFixture>>;

describe('API routes', () => {
  let s: Served;
  beforeAll(async () => {
    s = await serveFixture('node/api-route', { output: 'server' });
  });
  afterAll(() => s?.stop());

  test('Can get the request body', async () => {
    const res = await s.fetch('/recipes', { method: 'POST', body: JSON.stringify({ id: 2 }) });
    const json = await res.json();
    expect(json).toHaveLength(1);
    expect(json[0].name).toBe('Broccoli Soup');
  });

  test('Can get binary data', async () => {
    const res = await s.fetch('/binary', { method: 'POST', body: new Uint8Array([1, 2, 3, 4, 5]) });
    expect(Array.from(new Uint8Array(await res.arrayBuffer()))).toEqual([5, 4, 3, 2, 1]);
  });

  test('Can post large binary data', async () => {
    const body = crypto.randomBytes(64 * 1024 * 1024);
    const expected = crypto.createHash('sha256').update(body).digest();
    const res = await s.fetch('/hash', { method: 'POST', body });
    expect(Buffer.from(await res.arrayBuffer()).equals(expected)).toBe(true);
  });

  test('Can respond with SSR redirect', async () => {
    const res = await s.fetch('/redirect');
    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('/destination');
  });

  test('Can respond with Astro.redirect', async () => {
    const res = await s.fetch('/astro-redirect');
    expect(res.status).toBe(303);
    expect(res.headers.get('location')).toBe('/destination');
  });

  test('Can respond with Response.redirect', async () => {
    const res = await s.fetch('/response-redirect');
    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toMatch(/\/destination$/);
  });
});

describe('Bad URLs', () => {
  let s: Served;
  beforeAll(async () => {
    s = await serveFixture('node/bad-urls', { output: 'server' });
  });
  afterAll(() => s?.stop());

  test('Does not crash on bad urls', async () => {
    const weird = [
      '/\\xfs.bxss.me%3Fastrojs.com/hello-world',
      '/asdasdasd@ax_zX=.zxczas🐥%/úadasd000%/',
      '/%',
      '/%80',
      '/%c',
      '/%c0%80',
      '/%20foobar%',
    ];
    for (const path of weird) {
      const res = await rawGet(s.url, encodeURI(path).replace(/%25/g, '%'));
      expect([400, 404, 500], path).toContain(res.status);
    }
    const ok = await s.fetch('/');
    expect(await ok.text()).toBe('<!DOCTYPE html>Hello!');
  });

  test('Does not crash on URLs with hash fragments', async () => {
    for (const path of ['/#', '/#foo', '/#/path']) {
      expect((await s.fetch(path)).status, path).toBe(200);
    }
  });
});

describe('Encoded Pathname', () => {
  let s: Served;
  beforeAll(async () => {
    s = await serveFixture('node/encoded', { output: 'server' });
  });
  afterAll(() => s?.stop());

  test('Can get an Astro file', async () => {
    expect(await (await s.fetch(encodeURI('/什么'))).text()).toContain('什么</h1>');
  });

  test('Can get a Markdown file', async () => {
    expect(await (await s.fetch(encodeURI('/blog/什么'))).text()).toContain('什么</h1>');
  });
});
