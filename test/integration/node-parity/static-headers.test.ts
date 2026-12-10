// Ported from @astrojs/node test/static-headers.test.ts.
// Skipped: "does not leak socket close listeners" (Node static handler internals).
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { serveFixture } from '../helpers.ts';
import net from 'node:net';

type Served = Awaited<ReturnType<typeof serveFixture>>;

function requestWithHost(url: string, hostHeader: string): Promise<string> {
  const { hostname, port } = new URL(url);
  return new Promise((resolve, reject) => {
    const socket = net.connect(Number(port), hostname, () => {
      socket.write(`GET / HTTP/1.1\r\nHost: ${hostHeader}\r\nConnection: close\r\n\r\n`);
    });
    let body = '';
    socket.setEncoding('utf8');
    socket.on('data', (c) => (body += c));
    socket.on('end', () => resolve(body.split('\r\n')[0] ?? ''));
    socket.on('error', reject);
  });
}

function serve(variant: string, inline: Record<string, unknown> = {}) {
  const ctx = { s: undefined as unknown as Served, csp: async (_p: string) => '' };
  beforeAll(async () => {
    ctx.s = await serveFixture(
      'node/static-headers',
      { output: 'server', outDir: `./dist/${variant}/`, ...inline },
      { staticHeaders: true },
      variant
    );
    ctx.csp = async (path: string) => (await ctx.s.fetch(path)).headers.get('content-security-policy') ?? '';
  });
  afterAll(() => ctx.s?.stop());
  return ctx;
}

describe('Static headers', () => {
  const ctx = serve('root-base');

  test('CSP headers are added to the request', async () => {
    expect(await ctx.csp('/')).toContain('script-src');
  });
  test('CSP headers are added to dynamic route', async () => {
    expect(await ctx.csp('/one')).toContain('script-src');
  });
  test('CSP headers are matched to the exact page', async () => {
    expect(await ctx.csp('/')).not.toContain('example.com');
    const blog = await ctx.csp('/blog');
    expect(blog).toContain('https://blog.example.com');
    expect(blog).not.toContain('https://blog-post.example.com');
    expect(await ctx.csp('/blog/post')).toContain('https://blog-post.example.com');
  });
  test('CSP headers are added to a page requested with a trailing slash', async () => {
    expect(await ctx.csp('/blog/post/')).toContain('https://blog-post.example.com');
  });
  test('CSP headers are added to a page requested by its .html output file', async () => {
    const index = await ctx.csp('/index.html');
    expect(index).not.toBe('');
    expect(index).toBe(await ctx.csp('/'));
    const blog = await ctx.csp('/blog/index.html');
    expect(blog).toContain('https://blog.example.com');
    expect(blog).toBe(await ctx.csp('/blog'));
  });
  test('passes the request body through to on-demand routes', async () => {
    const origin = ctx.s.url.replace('127.0.0.1', 'localhost');
    const res = await ctx.s.fetch('/echo', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded', origin },
      body: 'message=hello',
    });
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('message=hello');
  });
  test('survives a request with a malformed port in the Host header', async () => {
    await requestWithHost(ctx.s.url, 'example.com:65536');
    expect((await ctx.s.fetch('/')).status).toBe(200);
  });
});

describe('Static headers with non-root base', () => {
  const ctx = serve('non-root-base', { base: '/docs' });

  test('CSP headers are added to the index route under the base path', async () => {
    expect(await ctx.csp('/docs/')).toContain('script-src');
  });
  test('CSP headers are added to a dynamic route under the base path', async () => {
    expect(await ctx.csp('/docs/one')).toContain('script-src');
  });
});

describe("Static headers with trailingSlash: 'always'", () => {
  const ctx = serve('trailing-slash-always', { trailingSlash: 'always' });

  test('CSP headers are added to a dynamic route', async () => {
    expect(await ctx.csp('/one/')).toContain('script-src');
  });
  test('CSP headers are matched to the exact page', async () => {
    expect(await ctx.csp('/')).not.toContain('example.com');
    const blog = await ctx.csp('/blog/');
    expect(blog).toContain('https://blog.example.com');
    expect(blog).not.toContain('https://blog-post.example.com');
  });
});
