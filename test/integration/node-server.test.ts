import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { buildFixture, rawGet, startNodeServer } from './helpers.ts';

type Server = Awaited<ReturnType<typeof startNodeServer>>;

describe('basic fixture on node-server', () => {
  let server: Server;

  beforeAll(async () => {
    const { outputDir } = await buildFixture('basic', { bodySizeLimit: 1024, staticHeaders: true });
    server = await startNodeServer(outputDir);
  });
  afterAll(() => server?.stop());

  test('prerendered page from static', async () => {
    const res = await fetch(`${server.url}/about`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/html');
    expect(await res.text()).toContain('about page');
  });

  test('on-demand page', async () => {
    const res = await fetch(`${server.url}/ssr`);
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('ip:127.0.0.1');
  });

  test('Host honoured only for allowedDomains', async () => {
    const good = await rawGet(server.url, '/ssr', { host: 'example.com' });
    expect(good.body).toContain('host:example.com');
    const evil = await rawGet(server.url, '/ssr', { host: 'evil.com' });
    expect(evil.body).not.toContain('evil.com');
  });

  test('X-Forwarded-For trusted only behind an allowed host', async () => {
    const good = await rawGet(server.url, '/ssr', { host: 'example.com', 'x-forwarded-for': '9.9.9.9' });
    expect(good.body).toContain('ip:9.9.9.9');
    const evil = await rawGet(server.url, '/ssr', { host: 'evil.com', 'x-forwarded-for': '9.9.9.9' });
    expect(evil.body).toContain('ip:127.0.0.1');
  });

  test('unknown path renders 404.astro', async () => {
    const res = await fetch(`${server.url}/nope`);
    expect(res.status).toBe(404);
    expect(await res.text()).toContain('custom-404-marker');
  });

  test('throwing page renders 500.astro', async () => {
    const res = await fetch(`${server.url}/boom`);
    expect(res.status).toBe(500);
    expect(await res.text()).toContain('custom-500-marker');
  });

  test('_astro assets are immutable', async () => {
    const html = await (await fetch(`${server.url}/about`)).text();
    const asset = html.match(/(?:href|src)="(\/_astro\/[^"]+\.(?:css|js))"/)?.[1];
    expect(asset).toBeDefined();
    const res = await fetch(`${server.url}${asset}`);
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toContain('immutable');
  });

  test('body limit', async () => {
    // Host 127.0.0.1 is not in allowedDomains, so Astro's request origin is localhost:<port>.
    const origin = server.url.replace('127.0.0.1', 'localhost');
    const big = await fetch(`${server.url}/api/echo`, {
      method: 'POST',
      body: 'x'.repeat(2048),
      headers: { origin },
    });
    expect(big.status).toBe(500);
    const small = await fetch(`${server.url}/api/echo`, {
      method: 'POST',
      body: 'x'.repeat(512),
      headers: { origin },
    });
    expect(small.status).toBe(200);
    expect(await small.text()).toBe('512');
  });

  test('malformed URI is 400', async () => {
    // h3 rejects the path before any handler runs: same status as @astrojs/node, h3's body.
    const res = await rawGet(server.url, '/%E0%A4%A');
    expect(res.status).toBe(400);
  });

  test('trailing slash redirect runs before static', async () => {
    const res = await fetch(`${server.url}/about/?a=1`, { redirect: 'manual' });
    expect(res.status).toBe(301);
    expect(res.headers.get('location')).toBe('/about?a=1');
  });

  test('public files are served once, at the base', async () => {
    const res = await fetch(`${server.url}/robots.txt`);
    expect(res.status).toBe(200);
    expect((await res.text()).trim()).toBe('robots');
  });

  test('keep-alive connections do not accumulate listeners', async () => {
    const http = await import('node:http');
    const agent = new http.Agent({ keepAlive: true, maxSockets: 1 });
    const { port } = new URL(server.url);
    try {
      for (let i = 0; i < 30; i++) {
        await new Promise<void>((resolve, reject) => {
          http
            .get({ host: '127.0.0.1', port, path: '/ssr', agent }, (res) => {
              res.resume();
              res.on('end', resolve);
            })
            .on('error', reject);
        });
      }
    } finally {
      agent.destroy();
    }
    expect(server.output()).not.toContain('MaxListenersExceededWarning');
  });

  test('static CSP header', async () => {
    const res = await fetch(`${server.url}/about`);
    expect(res.headers.get('content-security-policy')).toContain('script-src');
  });
});

describe('integrations after the adapter', () => {
  let server: Server;
  beforeAll(async () => {
    const { writeFile, readFile } = await import('node:fs/promises');
    const writer = (name: string, file: string) => ({
      name,
      hooks: {
        'astro:build:done': async ({ dir }: { dir: URL }) => {
          await writeFile(new URL(file, dir), name);
          // Like an HTML minifier: rewrite a prerendered page after the build.
          const page = new URL('about/index.html', dir);
          await writeFile(page, (await readFile(page, 'utf8')).replace('</body>', `<!--${name}--></body>`));
        },
      },
    });
    const { outputDir } = await buildFixture('basic', {}, 'late-integrations', {
      integrations: [
        writer('late-writer', 'late.txt'),
        // Like Starlight adding @astrojs/sitemap: an integration added from config:setup.
        {
          name: 'adds-one',
          hooks: {
            'astro:config:setup': ({ updateConfig }: any) =>
              updateConfig({ integrations: [writer('added-writer', 'added.txt')] }),
          },
        },
      ],
    });
    server = await startNodeServer(outputDir);
  });
  afterAll(() => server?.stop());

  test('files written by later astro:build:done hooks are in the Nitro output', async () => {
    expect(await (await fetch(`${server.url}/late.txt`)).text()).toBe('late-writer');
    expect(await (await fetch(`${server.url}/added.txt`)).text()).toBe('added-writer');
    const about = await (await fetch(`${server.url}/about`)).text();
    expect(about).toContain('<!--late-writer-->');
    expect(about).toContain('<!--added-writer-->');
  });
});

describe('custom build.assets', () => {
  let server: Server;
  beforeAll(async () => {
    const { outputDir } = await buildFixture('basic', {}, 'assets-dir', {
      build: { assets: 'static', inlineStylesheets: 'never' },
      outDir: './dist/assets-dir/',
    });
    server = await startNodeServer(outputDir);
  });
  afterAll(() => server?.stop());

  test('hashed assets under build.assets are immutable', async () => {
    const html = await (await fetch(`${server.url}/about`)).text();
    const asset = html.match(/(?:href|src)="(\/static\/[^"]+\.(?:css|js))"/)?.[1];
    expect(asset).toBeDefined();
    const res = await fetch(`${server.url}${asset}`);
    expect(res.headers.get('cache-control')).toContain('immutable');
  });
});

describe('no-error-pages fixture', () => {
  let server: Server;
  beforeAll(async () => {
    const { outputDir } = await buildFixture('no-error-pages');
    server = await startNodeServer(outputDir);
  });
  afterAll(() => server?.stop());

  test('falls back to Astro error responses', async () => {
    expect((await fetch(`${server.url}/nope`)).status).toBe(404);
    expect((await fetch(`${server.url}/boom`)).status).toBe(500);
    expect((await fetch(`${server.url}/`)).status).toBe(200);
  });
});

describe('base-file fixture', () => {
  let server: Server;
  beforeAll(async () => {
    const { outputDir } = await buildFixture('base-file');
    server = await startNodeServer(outputDir);
  });
  afterAll(() => server?.stop());

  test('base and file format', async () => {
    const page = await fetch(`${server.url}/docs/about`);
    expect(page.status).toBe(200);
    expect(await page.text()).toContain('docs about page');
    const redirect = await fetch(`${server.url}/docs/about/`, { redirect: 'manual' });
    expect(redirect.status).toBe(301);
    expect(redirect.headers.get('location')).toBe('/docs/about');
    const outside = await fetch(`${server.url}/about`);
    expect(outside.status).toBe(404);
    expect(await outside.text()).toContain('custom-404-marker');
    expect((await fetch(`${server.url}/docs`)).status).toBe(200);
  });
});
