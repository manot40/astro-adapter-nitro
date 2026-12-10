import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import type { CreatePreviewServer } from 'astro';
import { AstroError } from 'astro/errors';
import { startPreview } from 'nitro/builder';
import { serve } from 'srvx';

const OUTPUT_INFO_FILE = 'astro-adapter-nitro.json';

async function readOutputDir(outDir: URL): Promise<string> {
  const file = new URL(OUTPUT_INFO_FILE, outDir);
  try {
    return (JSON.parse(await readFile(file, 'utf8')) as { outputDir: string }).outputDir;
  } catch {
    throw new AstroError(
      `Could not find the Nitro output (${fileURLToPath(file)} is missing).`,
      'Run `astro build` before `astro preview`.',
    );
  }
}

const createPreviewServer: CreatePreviewServer = async (params) => {
  const outputDir = await readOutputDir(params.outDir);
  const preview = await startPreview({ rootDir: fileURLToPath(new URL('../', params.outDir)), outputDir });
  const hostname = process.env.HOST ?? params.host ?? '0.0.0.0';
  const server = serve({
    fetch: preview.fetch as (request: Request) => Response | Promise<Response>,
    port: params.port,
    hostname,
    silent: true,
  });
  await server.ready();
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
