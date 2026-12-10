import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { pathToFileURL } from 'node:url';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { buildFixture } from './helpers.ts';

let server: Server;
let url: string;

beforeAll(async () => {
  const { outputDir } = await buildFixture(
    'basic',
    { nitroConfig: { preset: 'node-middleware' } },
    'middleware'
  );
  const mod = await import(pathToFileURL(`${outputDir}/server/index.mjs`).href);
  expect(typeof mod.middleware).toBe('function');
  server = createServer((req, res) =>
    mod.middleware(req, res, (error?: Error) => {
      res.statusCode = error ? 500 : 418;
      res.end('fell through');
    })
  );
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((resolve) => server?.close(() => resolve())));

test('on-demand page', async () => {
  const res = await fetch(`${url}/ssr`);
  expect(res.status).toBe(200);
  expect(await res.text()).toContain('ip:127.0.0.1');
});

test('no static files on this preset', async () => {
  const res = await fetch(`${url}/about`);
  expect(res.status).toBe(404);
});

test('unknown path renders 404.astro', async () => {
  const res = await fetch(`${url}/nope`);
  expect(res.status).toBe(404);
  expect(await res.text()).toContain('custom-404-marker');
});

test("trailing slash is Astro core's redirect, not the static plugin", async () => {
  // The adapter adds no static redirect plugin on this preset (unit test
  // "no redirect plugin when the preset serves no static files"); Astro itself still
  // applies trailingSlash to every path. The host server serves /about.
  const res = await fetch(`${url}/about/?a=1`, { redirect: 'manual' });
  expect(res.status).toBe(301);
  expect(res.headers.get('location')).toBe('/about?a=1');
});
