// Ported from @astrojs/node test/image.test.ts. This adapter uses Astro's generic
// image endpoint in production instead of the Node one.
import { cp, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inferRemoteSize } from 'astro/assets/utils/inferRemoteSize.js';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { serveFixture, startNodeServer } from '../helpers.ts';

type Served = Awaited<ReturnType<typeof serveFixture>>;

const imgSrc = (html: string, alt: string) =>
  html
    .match(new RegExp(`<img[^>]*alt="${alt}"[^>]*>`))?.[0]
    .match(/src="([^"]+)"/)?.[1]
    ?.replaceAll('&#38;', '&')
    .replaceAll('&amp;', '&');

describe('Image endpoint', () => {
  let s: Served;
  beforeAll(async () => {
    s = await serveFixture('node/image', { output: 'server', image: { domains: ['images.unsplash.com'] } });
  });
  afterAll(() => s?.stop());

  test('it returns local images', async () => {
    const res = await s.fetch('/');
    expect(res.status).toBe(200);
    const src = imgSrc(await res.text(), 'Penguins');
    const size = await inferRemoteSize(`${s.url}${src}`);
    expect(size).toMatchObject({ format: 'webp', width: 50, height: 33 });
  });

  test('it returns remote images', async () => {
    const src = imgSrc(await (await s.fetch('/')).text(), 'Cornwall');
    const size = await inferRemoteSize(`${s.url}${src}`);
    expect(size).toMatchObject({ format: 'webp', width: 400, height: 300 });
  });

  test('refuses images from unknown domains', async () => {
    expect((await s.fetch('/_image?href=https://example.com/image.jpg&w=100&h=100&f=webp&q=75')).status).toBe(
      403
    );
  });

  test('refuses common URL bypasses', async () => {
    const path =
      'raw.githubusercontent.com/projectdiscovery/nuclei-templates/refs/heads/main/helpers/payloads/retool-xss.svg';
    for (const href of [
      `HTTP://${path}`,
      `HttpS://${path}`,
      `//${path}`,
      `//${path}?param=https://example.com`,
      `/%2f${path}`,
      `/%5c${path}`,
      `/\\${path}`,
      `///${path}`,
      `http:\\\\${path}`,
      `\\\\${path}`,
      `\\${path}`,
      `    https://${path}`,
      `\thttps://${path}`,
      `\nhttps://${path}`,
      `\rhttps://${path}`,
    ]) {
      expect((await s.fetch(`/_image?href=${encodeURIComponent(href)}&f=svg`)).status, href).toBe(403);
    }
  });

  describe('the output folder is moved', () => {
    let moved: Awaited<ReturnType<typeof startNodeServer>>;
    let dir: string;
    beforeAll(async () => {
      dir = await mkdtemp(join(tmpdir(), 'astro-adapter-nitro-moved-'));
      await cp(s.outputDir, join(dir, '.output'), { recursive: true });
      moved = await startNodeServer(join(dir, '.output'));
    });
    afterAll(async () => {
      await moved?.stop();
      await rm(dir, { recursive: true, force: true });
    });

    test('it returns local images', async () => {
      const src = imgSrc(await (await fetch(`${moved.url}/`)).text(), 'Penguins');
      const size = await inferRemoteSize(`${moved.url}${src}`);
      expect(size).toMatchObject({ format: 'webp', width: 50, height: 33 });
    });
  });
});
