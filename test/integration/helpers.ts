import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import http from 'node:http';
import { connect as netConnect, createServer, type AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import { build } from 'astro';
import createIntegration from '../../dist/index.mjs';
import type { UserOptions } from '../../src/types.ts';

export function fixtureRoot(name: string): string {
  return fileURLToPath(new URL(`../fixtures/${name}/`, import.meta.url));
}

/** Builds a fixture. `variant` keeps outputs of differently configured builds apart. */
export async function buildFixture(
  name: string,
  options: UserOptions = {},
  variant = 'default',
  inline: Record<string, unknown> = {}
): Promise<{ root: string; outputDir: string }> {
  const root = fixtureRoot(name);
  const outDir = `./dist/${variant}/`;
  await build({
    root,
    outDir,
    logLevel: 'warn',
    ...inline,
    adapter: createIntegration({
      ...options,
      nitroConfig: {
        ...options.nitroConfig,
        output: { dir: `./.output/${variant}`, ...options.nitroConfig?.output },
      } as UserOptions['nitroConfig'],
    }),
  } as Parameters<typeof build>[0]);
  const info = JSON.parse(
    await readFile(new URL(`${outDir}astro-adapter-nitro.json`, `file://${root}`), 'utf8')
  );
  return { root, outputDir: info.outputDir };
}

export async function freePort(): Promise<number> {
  return new Promise((resolve) => {
    const srv = createServer();
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address() as AddressInfo;
      srv.close(() => resolve(port));
    });
  });
}

export async function startNodeServer(
  outputDir: string,
  opts: { cwd?: string } = {}
): Promise<{ url: string; output: () => string; stop(): Promise<void> }> {
  const port = await freePort();
  const env: NodeJS.ProcessEnv = { ...process.env, PORT: String(port), HOST: '127.0.0.1' };
  delete env.NITRO_PORT;
  delete env.NITRO_HOST;
  const child = spawn(process.execPath, [`${outputDir}/server/index.mjs`], {
    cwd: opts.cwd,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  child.stdout.on('data', (d) => (output += d));
  child.stderr.on('data', (d) => (output += d));
  const url = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + 15_000;
  for (;;) {
    if (child.exitCode !== null) throw new Error(`Server exited early:\n${output}`);
    try {
      await fetch(url, { redirect: 'manual' });
      break;
    } catch {
      if (Date.now() > deadline) throw new Error(`Server did not start:\n${output}`);
      await new Promise((r) => setTimeout(r, 100));
    }
  }
  return {
    url,
    output: () => output,
    stop: () =>
      new Promise<void>((resolve) => {
        if (child.exitCode !== null) return resolve();
        child.once('exit', () => resolve());
        child.kill('SIGTERM');
      }),
  };
}

/** A raw request, for paths `fetch` would normalize or reject. */
export function rawGet(url: string, path: string, headers: Record<string, string> = {}) {
  const { hostname, port } = new URL(url);
  return new Promise<{ status: number; headers: http.IncomingHttpHeaders; body: string }>(
    (resolve, reject) => {
      const req = http.request({ hostname, port, path, method: 'GET', headers }, (res) => {
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (c) => (body += c));
        res.on('end', () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body }));
      });
      req.on('error', reject);
      req.end();
    }
  );
}

/** Builds a fixture on `node-server` and starts it. */
export async function serveFixture(
  name: string,
  inline: Record<string, unknown> = {},
  options: UserOptions = {},
  variant = 'default'
) {
  const { outputDir, root } = await buildFixture(name, options, variant, inline);
  const server = await startNodeServer(outputDir);
  return {
    ...server,
    outputDir,
    root,
    fetch: (path: string, init?: RequestInit) =>
      fetch(`${server.url}${path}`, { redirect: 'manual', ...init }),
  };
}

/** Sends the request line as is (like `curl --path-as-is`). */
export function rawRequest(url: string, target: string): Promise<{ statusLine: string; head: string }> {
  const { hostname, port } = new URL(url);
  return new Promise((resolve, reject) => {
    const socket = netConnect(Number(port), hostname, () => {
      socket.write(`GET ${target} HTTP/1.1\r\nHost: ${hostname}:${port}\r\nConnection: close\r\n\r\n`);
    });
    let data = '';
    socket.setEncoding('utf8');
    socket.on('data', (chunk) => (data += chunk));
    socket.on('error', reject);
    socket.on('end', () => {
      const head = data.split('\r\n\r\n')[0] ?? '';
      resolve({ statusLine: head.split('\r\n')[0] ?? '', head });
    });
  });
}
