import { spawn, type ChildProcess } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { buildFixture, fixtureRoot, freePort, startNodeServer } from './helpers.ts';

// `astro dev` runs as its own process: Vite inside Vitest's module runner does not
// serve Astro pages. `--ignore-lock` keeps it in the foreground: Astro 7 otherwise
// backgrounds it when it detects an agent, and the background launcher can wait 30 s.
const cleanEnv = Object.fromEntries(
  Object.entries(process.env).filter(([k]) => !k.startsWith('VITEST') && k !== 'NODE_ENV' && k !== 'TEST')
);
const astroBin = join(createRequire(import.meta.url).resolve('astro/package.json'), '../bin/astro.mjs');

const root = fixtureRoot('nitro-routes');
const routeFile = join(root, 'server/routes/api/hello.ts');
const nitroOptions = { nitroConfig: { serverDir: './server' } };

describe('astro dev with Nitro routes', () => {
  let url: string;
  let original: string;
  let dev: ChildProcess | undefined;
  let output = '';

  beforeAll(async () => {
    original = await readFile(routeFile, 'utf8');
    const port = await freePort();
    url = `http://127.0.0.1:${port}`;
    dev = spawn(
      process.execPath,
      [astroBin, 'dev', '--ignore-lock', '--root', root, '--port', String(port), '--host', '127.0.0.1'],
      { env: cleanEnv, stdio: ['ignore', 'pipe', 'pipe'] }
    );
    dev.stdout?.on('data', (chunk) => (output += chunk));
    dev.stderr?.on('data', (chunk) => (output += chunk));
    for (let i = 0; ; i++) {
      if (i > 300 || dev.exitCode !== null) throw new Error(`astro dev did not start:\n${output}`);
      try {
        if ((await fetch(`${url}/`)).status === 200) break;
      } catch {}
      await new Promise((r) => setTimeout(r, 100));
    }
  }, 40_000);
  afterAll(async () => {
    await writeFile(routeFile, original);
    // Wait for it to exit, so the production build below has the fixture to itself.
    if (dev && dev.exitCode === null) {
      const exited = new Promise((resolve) => dev!.once('exit', resolve));
      dev.kill('SIGTERM');
      await exited;
    }
  });

  test('serves the Nitro route', async () => {
    const res = await fetch(`${url}/api/hello`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ hello: 'nitro' });
  });

  test('serves Astro pages', async () => {
    const res = await fetch(`${url}/`);
    const text = await res.text();
    expect(res.status, text.slice(0, 500)).toBe(200);
    expect(text).toContain('astro page');
  });

  test('reloads an edited route', async () => {
    await writeFile(routeFile, original.replace("hello: 'nitro'", "hello: 'reloaded'"));
    let body: unknown;
    for (let i = 0; i < 100; i++) {
      body = await (await fetch(`${url}/api/hello`)).json().catch(() => undefined);
      if ((body as { hello?: string })?.hello === 'reloaded') break;
      await new Promise((r) => setTimeout(r, 100));
    }
    expect(body).toEqual({ hello: 'reloaded' });
  }, 20_000);
});

describe('Nitro routes in production', () => {
  let server: Awaited<ReturnType<typeof startNodeServer>>;
  beforeAll(async () => {
    const { outputDir } = await buildFixture('nitro-routes', nitroOptions);
    server = await startNodeServer(outputDir);
  });
  afterAll(() => server?.stop());

  test('answers the Nitro route and the Astro page', async () => {
    expect(await (await fetch(`${server.url}/api/hello`)).json()).toEqual({ hello: 'nitro' });
    expect(await (await fetch(`${server.url}/`)).text()).toContain('astro page');
  });
});
