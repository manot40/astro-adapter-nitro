import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import type { CreatePreviewServer } from 'astro';
import { AstroError } from 'astro/errors';
import { startPreview } from 'nitro/builder';
import { serve } from 'srvx';
import { resolveStaticRedirect } from './runtime/static-redirect.ts';
import type { OutputInfo } from './types.ts';

const OUTPUT_INFO_FILE = 'astro-adapter-nitro.json';

async function readOutputInfo(outDir: URL): Promise<OutputInfo> {
  const file = new URL(OUTPUT_INFO_FILE, outDir);
  try {
    return JSON.parse(await readFile(file, 'utf8')) as OutputInfo;
  } catch {
    throw new AstroError(
      `Could not find the Nitro output (${fileURLToPath(file)} is missing).`,
      'Run `astro build` before `astro preview`.',
    );
  }
}

const createPreviewServer: CreatePreviewServer = async (params) => {
  const info = await readOutputInfo(params.outDir);
  const preview = await startPreview({ rootDir: info.rootDir, outputDir: info.outputDir });
  const hostname = process.env.HOST ?? params.host ?? '0.0.0.0';

  // Nitro's preview serves static files before the server entry runs, so the
  // adapter's trailing-slash redirects are applied here, as in production.
  const handler = async (request: Request): Promise<Response> => {
    const url = new URL(request.url);
    const location = info.staticRedirects
      ? resolveStaticRedirect(request.method, url.pathname, url.search, info.staticRedirects)
      : undefined;
    if (location) return new Response(null, { status: 301, headers: { location } });
    const response = await preview.fetch(request as never);
    if (response.status !== 200 || !params.headers) return response;
    const headers = new Headers(response.headers);
    for (const [name, value] of Object.entries(params.headers)) {
      if (value !== undefined) headers.set(name, Array.isArray(value) ? value.join(', ') : String(value));
    }
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  };

  const server = serve({ fetch: handler, port: params.port, hostname, silent: true });
  try {
    await server.ready();
  } catch (error) {
    await preview.close();
    throw error;
  }
  params.logger.info(`Preview server listening on ${server.url ?? `http://${hostname}:${params.port}`}`);

  let resolveClosed!: () => void;
  const closed = new Promise<void>((resolve) => (resolveClosed = resolve));
  return {
    host: hostname,
    port: params.port,
    closed: () => closed,
    async stop() {
      await server.close(true);
      await preview.close();
      resolveClosed();
    },
  };
};

export default createPreviewServer;
