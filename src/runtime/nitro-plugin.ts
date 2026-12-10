import staticData from '#astro-adapter-nitro/static';
import { resolveStaticRedirect } from './static-redirect.ts';

interface MiddlewareEvent {
  req: Request;
  url: URL;
}
type Middleware = (event: MiddlewareEvent, next: () => unknown) => unknown;
interface NitroAppLike {
  h3: { '~middleware': Middleware[] };
}

const redirects = staticData.trailingSlash !== 'ignore' && staticData.pages.length > 0;

/**
 * Applies Astro's `trailingSlash` rule to prerendered pages in front of Nitro's static
 * handler, which would otherwise serve them at both `/x/` and `/x`.
 *
 * `~middleware` is h3 internal: Nitro pushes its static handler there before plugins
 * run, and resets the composed chain after them. The integration test
 * "trailing slash redirect runs before static" pins this.
 */
export default function astroAdapterNitroPlugin(nitroApp: NitroAppLike): void {
  if (!redirects) return;
  const middleware: Middleware = (event, next) => {
    const location = resolveStaticRedirect(
      event.req.method,
      event.url.pathname,
      event.url.search,
      staticData
    );
    if (!location) return next();
    return new Response(null, { status: 301, headers: { location } });
  };
  nitroApp.h3['~middleware'].unshift(middleware);
}
