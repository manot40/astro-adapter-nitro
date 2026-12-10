import type { RouteType } from 'astro';
import { createApp } from 'astro/app/entrypoint';
import { setGetEnv } from 'astro/env/setup';
import * as config from 'virtual:astro-adapter-nitro:config';
import { errorPages } from '#astro-adapter-nitro/static';
import { createErrorPageFetch } from './error-pages.ts';
import { installRejectionLogging } from './rejections.ts';
import { toAstroRequest } from './request.ts';

const PRERENDERED_ROUTE_TYPES: ReadonlyArray<RouteType> = ['page', 'endpoint'];

setGetEnv((key) => process.env[key]);

const app = createApp({ streaming: !config.experimentalDisableStreaming });
const logger = app.adapterLogger;
const runInContext = installRejectionLogging(logger);
const prerenderedErrorPageFetch = createErrorPageFetch(async (key) => errorPages[key] ?? null);

function serverPort(): number {
  const fromEnv = Number(process.env.NITRO_PORT ?? process.env.PORT);
  return Number.isFinite(fromEnv) && fromEnv > 0 ? fromEnv : config.port;
}

function text(status: number, body: string): Response {
  return new Response(body, { status, headers: { 'content-type': 'text/plain; charset=utf-8' } });
}

async function fetch(incoming: Request): Promise<Response> {
  try {
    decodeURI(new URL(incoming.url).pathname);
  } catch {
    return text(400, 'Bad request.');
  }

  let request: Request;
  let clientAddress: string | undefined;
  try {
    ({ request, clientAddress } = toAstroRequest(incoming, {
      allowedDomains: app.getAllowedDomains?.() ?? [],
      bodySizeLimit: config.bodySizeLimit,
      port: serverPort(),
    }));
  } catch (error) {
    logger.error(`Could not render ${incoming.url}\n${error instanceof Error ? error.stack : String(error)}`);
    return text(500, 'Internal Server Error');
  }

  try {
    // Include prerendered routes so static-mode redirects stay dynamic; a prerendered
    // page or endpoint is never rendered on demand, so match again without them.
    let routeData = app.match(request, true);
    if (routeData?.prerender && PRERENDERED_ROUTE_TYPES.includes(routeData.type)) {
      routeData = app.match(request);
    }
    const waitUntil = (incoming as { waitUntil?: (p: Promise<unknown>) => void }).waitUntil?.bind(incoming);
    return await runInContext({ url: request.url, logger }, () =>
      app.render(request, {
        addCookieHeader: true,
        routeData,
        clientAddress,
        waitUntil,
        prerenderedErrorPageFetch,
      }),
    );
  } catch (error) {
    logger.error(`Could not render ${request.url}\n${error instanceof Error ? error.stack : String(error)}`);
    return text(500, 'Internal Server Error');
  }
}

export default { fetch };
