import { createRequestFromNodeRequest, getAbortControllerCleanup } from 'astro/app/node';
import type { IncomingMessage } from 'node:http';

type AllowedDomains = NonNullable<
  NonNullable<Parameters<typeof createRequestFromNodeRequest>[1]>['allowedDomains']
>;

interface SrvxRequest extends Request {
  ip?: string;
  runtime?: { node?: { req: IncomingMessage } };
}

export interface ToAstroRequestOptions {
  allowedDomains: AllowedDomains;
  bodySizeLimit: number | undefined;
  port: number;
}

/**
 * On Node runtimes, builds Astro's request from the raw Node request exactly as
 * `@astrojs/node` does (forwarded headers checked against `allowedDomains`, body
 * size limit, client address). Elsewhere the web request is used as is.
 */
export function toAstroRequest(
  request: Request,
  opts: ToAstroRequestOptions
): { request: Request; clientAddress: string | undefined; cleanup: () => void } {
  const nodeReq = (request as SrvxRequest).runtime?.node?.req;
  if (nodeReq) {
    return {
      request: createRequestFromNodeRequest(nodeReq, {
        allowedDomains: opts.allowedDomains,
        bodySizeLimit: opts.bodySizeLimit,
        port: opts.port,
      }),
      // Astro stores the (forwarded or socket) client address on the request itself.
      clientAddress: undefined,
      // Removes the socket `close` listener Astro added; `@astrojs/node` runs it when
      // the response finishes. Without it, keep-alive sockets collect listeners.
      cleanup: () => getAbortControllerCleanup(nodeReq)?.(),
    };
  }
  return { request, clientAddress: (request as SrvxRequest).ip, cleanup: () => {} };
}
