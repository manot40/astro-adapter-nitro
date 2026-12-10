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
  const fromEnv = Number(process.env.NITRO_PORT || process.env.PORT);
  return Number.isFinite(fromEnv) && fromEnv > 0 ? fromEnv : config.port;
}

function text(status: number, body: string): Response {
  return new Response(body, { status, headers: { 'content-type': 'text/plain; charset=utf-8' } });
}

/**
 * When rendering fails mid-stream, send `Internal server error` and then fail the
 * stream, as `@astrojs/node`'s `writeResponse` does, so the client sees a started
 * response that is cut off rather than an empty hang-up.
 */
function guardStream(response: Response, done: () => void): Response {
  if (!response.body) {
    done();
    return response;
  }
  const reader = response.body.getReader();
  let failure: { error: unknown } | undefined;
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      // Fail on the read after the message, one macrotask later: Node holds the first
      // write of a response until the next tick, and failing now would drop it.
      if (failure) {
        await new Promise((resolve) => setTimeout(resolve, 0));
        return controller.error(failure.error);
      }
      try {
        const chunk = await reader.read();
        if (chunk.done) {
          done();
          controller.close();
        } else controller.enqueue(chunk.value);
      } catch (error) {
        done();
        failure = { error };
        controller.enqueue(new TextEncoder().encode('Internal server error'));
      }
    },
    cancel(reason) {
      done();
      return reader.cancel(reason).catch(() => {});
    },
  });
  return new Response(body, {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
  });
}

async function fetch(incoming: Request): Promise<Response> {
  try {
    decodeURI(new URL(incoming.url).pathname);
  } catch {
    return text(400, 'Bad request.');
  }

  let request: Request;
  let clientAddress: string | undefined;
  let cleanup: () => void;
  try {
    ({ request, clientAddress, cleanup } = toAstroRequest(incoming, {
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
    const response = await runInContext({ url: request.url, logger }, () =>
      app.render(request, {
        addCookieHeader: true,
        routeData,
        clientAddress,
        waitUntil,
        prerenderedErrorPageFetch,
      })
    );
    return guardStream(response, cleanup);
  } catch (error) {
    cleanup();
    logger.error(`Could not render ${request.url}\n${error instanceof Error ? error.stack : String(error)}`);
    return text(500, 'Internal Server Error');
  }
}

export default { fetch };
