// Ported from @astrojs/node test/sessions.test.ts, session-false.test.ts,
// relocated-dist.test.ts and unhandled-rejection-shared.test.ts.
import { cp, mkdtemp, readdir, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import createIntegration from '../../../dist/index.mjs';
import { buildFixture, serveFixture, startNodeServer } from '../helpers.ts';

type Served = Awaited<ReturnType<typeof serveFixture>>;
const sessionId = (res: Response) => res.headers.getSetCookie()[0]?.split(';')[0]?.split('=')[1];

describe('Astro.session', () => {
  let s: Served;
  beforeAll(async () => {
    s = await serveFixture('node/sessions', { output: 'server' });
  });
  afterAll(() => s?.stop());

  test('can regenerate session cookies upon request', async () => {
    const first = sessionId(await s.fetch('/regenerate'));
    const second = sessionId(await s.fetch('/regenerate', { headers: { cookie: `astro-session=${first}` } }));
    expect(first).toBeDefined();
    expect(second).not.toBe(first);
  });

  test('can save session data by value', async () => {
    const firstRes = await s.fetch('/update');
    expect((await firstRes.json()).previousValue).toBe('none');
    const second = await s.fetch('/update', { headers: { cookie: `astro-session=${sessionId(firstRes)}` } });
    expect((await second.json()).previousValue).toBe('expected');
  });

  test('can save and restore URLs in session data', async () => {
    const origin = s.url.replace('127.0.0.1', 'localhost');
    const post = (cookie?: string, favoriteUrl = 'https://domain.invalid') =>
      s.fetch('/_actions/addUrl', {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin, ...(cookie ? { cookie } : {}) },
        body: JSON.stringify({ favoriteUrl }),
      });
    const first = await post();
    expect(first.ok).toBe(true);
    expect(await first.text()).toContain('Favorite URL set to https://domain.invalid/ from nothing');
    const second = await post(`astro-session=${sessionId(first)}`, 'https://example.com');
    expect(await second.text()).toContain(
      'Favorite URL set to https://example.com/ from https://domain.invalid/'
    );
  });
});

describe('session: false', () => {
  async function runConfigSetup(session: unknown, preset?: string) {
    const root = pathToFileURL(resolve('/project') + sep);
    const logs: string[] = [];
    let updated: any;
    const integration = createIntegration(preset ? { nitroConfig: { preset } } : {});
    await (integration.hooks['astro:config:setup'] as any)({
      command: 'build',
      config: {
        root,
        session,
        cacheDir: new URL('./.astro/', root),
        image: { endpoint: { route: undefined, entrypoint: undefined } },
        server: { host: false, port: 4321 },
      },
      logger: {
        info: (m: string) => logs.push(m),
        warn: (m: string) => logs.push(m),
        error() {},
        debug() {},
      },
      updateConfig: (config: any) => (updated = config),
      addWatchFile() {},
    });
    return { session: updated?.session, logs };
  }

  test('wires no session driver when sessions are disabled', async () => {
    const { session, logs } = await runConfigSetup(false);
    expect(session).toBe(false);
    expect(logs.some((m) => m.includes('Enabling sessions'))).toBe(false);
  });
  test('does not override a driver the user configured', async () => {
    const { session, logs } = await runConfigSetup({ driver: { entrypoint: 'custom-driver' } });
    expect(session?.driver).toEqual({ entrypoint: 'custom-driver' });
    expect(logs.some((m) => m.includes('Enabling sessions'))).toBe(false);
  });
  test('still wires filesystem storage by default', async () => {
    const { session, logs } = await runConfigSetup(undefined);
    expect(session.driver.config.base).toBe('.astro/sessions');
    expect(logs.some((m) => m.includes('Enabling sessions with filesystem storage'))).toBe(true);
  });
  test('non-Node presets get no filesystem default (adapter addition)', async () => {
    const { session } = await runConfigSetup(undefined, 'bun');
    expect(session?.driver).toBeUndefined();
  });
});

describe('relocated build output', () => {
  let server: Awaited<ReturnType<typeof startNodeServer>>;
  let dir: string;
  beforeAll(async () => {
    const { outputDir } = await buildFixture('node/relocated-dist', {}, 'default', { output: 'server' });
    dir = await mkdtemp(join(tmpdir(), 'astro-adapter-nitro-relocated-'));
    await cp(outputDir, join(dir, '.output'), { recursive: true });
    server = await startNodeServer(join(dir, '.output'), { cwd: dir });
  });
  afterAll(async () => {
    await server?.stop();
    await rm(dir, { recursive: true, force: true });
  });

  test('renders on-demand pages', async () => {
    const res = await fetch(`${server.url}/`);
    expect(res.status).toBe(200);
    expect(await res.text()).toMatch(/on-demand/);
  });
  test('serves prerendered pages', async () => {
    const res = await fetch(`${server.url}/prerendered/`);
    expect(res.status).toBe(200);
    expect(await res.text()).toMatch(/prerendered/);
  });
  test('serves static files from the relocated output', async () => {
    const res = await fetch(`${server.url}/hello.txt`);
    expect((await res.text()).trim()).toBe('hello from public');
  });
  test('resolves the session base from the working directory', async () => {
    const res = await fetch(`${server.url}/session`);
    expect(res.status).toBe(200);
    await res.json();
    const sessionsDir = join(dir, 'node_modules/.astro/sessions');
    for (let i = 0; i < 100 && !(existsSync(sessionsDir) && (await readdir(sessionsDir)).length > 0); i++) {
      await new Promise((r) => setTimeout(r, 50));
    }
    expect((await readdir(sessionsDir)).length).toBeGreaterThan(0);
  });
});

describe('unhandled rejections', () => {
  let s: Served;
  beforeAll(async () => {
    s = await serveFixture('node/unhandled-rejection-shared', { output: 'server', logLevel: 'info' });
  });
  afterAll(() => s?.stop());

  test('attributes in-request rejections to the URL', async () => {
    const before = s.output().length;
    const res = await s.fetch('/boom');
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('ok');
    await new Promise((r) => setTimeout(r, 200));
    const slice = s.output().slice(before);
    expect(slice.match(/Unhandled rejection while rendering/g) ?? []).toHaveLength(1);
    expect(slice).toMatch(/\/boom/);
    expect(slice).not.toMatch(/outside request context/);
    expect(await (await s.fetch('/exit-code')).text()).toBe('undefined');
  });
});
