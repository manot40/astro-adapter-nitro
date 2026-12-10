import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { buildFixture, fixtureRoot, freePort, startNodeServer } from './helpers.ts';

// `astro dev` runs as its own process: Vite inside Vitest's module runner does not
// serve Astro pages. `--background` because Astro 7 backgrounds it anyway when it
// detects an agent, and it is stopped with `astro dev stop`.
const exec = promisify(execFile);
const cleanEnv = Object.fromEntries(
  Object.entries(process.env).filter(([k]) => !k.startsWith('VITEST') && k !== 'NODE_ENV' && k !== 'TEST')
);
const run = (cmd: string, args: string[]) => exec(cmd, args, { env: cleanEnv });
const astroBin = join(createRequire(import.meta.url).resolve('astro/package.json'), '../bin/astro.mjs');

const root = fixtureRoot('nitro-routes');
const routeFile = join(root, 'server/routes/api/hello.ts');
const nitroOptions = { nitro: { serverDir: './server' } };

describe('astro dev with Nitro routes', () => {
  let url: string;
  let original: string;

  beforeAll(async () => {
    original = await readFile(routeFile, 'utf8');
    const port = await freePort();
    url = `http://127.0.0.1:${port}`;
    await run(process.execPath, [astroBin, 'dev', 'stop', '--root', root]).catch(() => {});
    await run(process.execPath, [
      astroBin,
      'dev',
      '--background',
      '--root',
      root,
      '--port',
      String(port),
      '--host',
      '127.0.0.1',
    ]);
    for (let i = 0; ; i++) {
      if (i > 300) {
        const logs = await run(process.execPath, [astroBin, 'dev', 'logs', '--root', root]).catch((e) => e);
        throw new Error(`astro dev did not start:\n${logs.stdout ?? ''}${logs.stderr ?? ''}`);
      }
      try {
        if ((await fetch(`${url}/`)).status === 200) break;
      } catch {}
      await new Promise((r) => setTimeout(r, 100));
    }
  });
  afterAll(async () => {
    await writeFile(routeFile, original);
    await run(process.execPath, [astroBin, 'dev', 'stop', '--root', root]).catch(() => {});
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
