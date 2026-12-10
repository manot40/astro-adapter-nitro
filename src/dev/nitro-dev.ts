import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Socket } from 'node:net';
import type { AstroIntegrationLogger } from 'astro';
import { build, createDevServer, createNitro, prepare } from 'nitro/builder';
import { sendNodeResponse, NodeRequest } from 'srvx/node';
import type { ViteDevServer } from 'vite';
import type { ResolvedOptions } from '../types.ts';

/**
 * Runs Nitro's own routes (`serverDir`) next to Astro in `astro dev`: requests that
 * match a Nitro route go to a Nitro dev server, everything else to Astro.
 * No-op unless `nitro.serverDir` is set.
 */
export async function setupNitroDev(
  server: ViteDevServer,
  options: ResolvedOptions,
  root: string,
  logger: AstroIntegrationLogger,
): Promise<void> {
  if (!options.nitro.serverDir) return;

  const nitro = await createNitro({
    ...options.nitro,
    rootDir: root,
    dev: true,
    serverEntry: false,
    preset: 'nitro-dev',
    compatibilityDate: options.compatibilityDate as never,
    logLevel: options.nitro.logLevel ?? 'warn',
  });
  const devServer = createDevServer(nitro);
  await prepare(nitro);
  await build(nitro);

  const matches = (method: string | undefined, url: string | undefined) => {
    const pathname = new URL(url ?? '/', 'http://localhost').pathname;
    return nitro.routing.routes.match(method ?? 'GET', pathname) !== undefined;
  };

  server.middlewares.use((req: IncomingMessage, res: ServerResponse, next: (error?: unknown) => void) => {
    if (!matches(req.method, req.url)) return next();
    const request = new NodeRequest({ req, res });
    Promise.resolve(devServer.fetch(request))
      .then((response) => sendNodeResponse(res, response))
      .catch(next);
  });

  server.httpServer?.on('upgrade', (req: IncomingMessage, socket: Socket, head: Buffer) => {
    if (matches(req.method, req.url)) void devServer.upgrade(req, socket, head);
  });

  server.httpServer?.once('close', () => {
    void devServer.close().then(() => nitro.close());
  });

  logger.info(`Nitro routes from ${options.nitro.serverDir} are served in dev`);
}
