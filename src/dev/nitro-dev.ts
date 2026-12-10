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
  });
  const devServer = createDevServer(nitro);
  try {
    await prepare(nitro);
    await build(nitro);
  } catch (error) {
    await devServer.close().catch(() => {});
    await nitro.close();
    throw error;
  }

  // The request target as a path (no URL parsing: `//x` is a path here, not a host).
  const matches = (method: string | undefined, url: string | undefined) => {
    const target = url ?? '/';
    const end = target.search(/[?#]/);
    const pathname = end === -1 ? target : target.slice(0, end);
    return nitro.routing.routes.match(method ?? 'GET', pathname) !== undefined;
  };

  server.middlewares.use((req: IncomingMessage, res: ServerResponse, next: (error?: unknown) => void) => {
    if (!matches(req.method, req.url)) return next();
    const request = new NodeRequest({ req, res });
    Promise.resolve(devServer.fetch(request))
      .then((response) => sendNodeResponse(res, response))
      .catch(next);
  });

  const onUpgrade = (req: IncomingMessage, socket: Socket, head: Buffer) => {
    if (matches(req.method, req.url)) void devServer.upgrade(req, socket, head);
  };
  server.httpServer?.on('upgrade', onUpgrade);

  let closed = false;
  const close = async () => {
    if (closed) return;
    closed = true;
    server.httpServer?.off('upgrade', onUpgrade);
    await devServer.close().catch(() => {});
    await nitro.close();
  };
  server.httpServer?.once('close', () => void close());
  // Without an HTTP server (Vite middleware mode), close with Vite.
  const viteClose = server.close.bind(server);
  server.close = async () => {
    await close();
    return viteClose();
  };

  logger.info(`Nitro routes from ${options.nitro.serverDir} are served in dev`);
}
