import type { StaticRedirectData } from '../build/stage.ts';

/** Browsers fold `\` to `/`, so `/\host` is scheme-relative like `//host`. */
function isSchemeRelative(path: string): boolean {
  return path.slice(0, 2).replace(/\\/g, '/') === '//';
}

function removeBase(pathname: string, base: string): string | undefined {
  if (base === '/') return pathname;
  if (pathname === base) return '/';
  if (pathname.startsWith(`${base}/`)) return pathname.slice(base.length);
  return undefined;
}

/**
 * Astro's `trailingSlash` rule for prerendered pages, as `@astrojs/node`'s static
 * handler applies it. Returns the `Location` of a 301, or `undefined`.
 */
export function resolveStaticRedirect(
  method: string,
  pathname: string,
  search: string,
  data: StaticRedirectData,
): string | undefined {
  if (data.trailingSlash === 'ignore') return undefined;
  if (method !== 'GET' && method !== 'HEAD') return undefined;
  if (isSchemeRelative(pathname)) return undefined;

  const baseless = removeBase(pathname, data.base);
  if (baseless === undefined) return undefined;

  let decoded: string;
  try {
    decoded = decodeURI(baseless);
  } catch {
    return undefined;
  }
  const hasSlash = pathname.endsWith('/');
  const page = decoded.length > 1 ? decoded.replace(/\/+$/, '') : '/';
  if (!data.pages.includes(page)) return undefined;

  if (data.trailingSlash === 'never' && hasSlash && pathname !== '/') {
    return pathname.replace(/\/+$/, '') + search;
  }
  if (data.trailingSlash === 'always' && !pathname.endsWith('/')) {
    return `${pathname}/${search}`;
  }
  return undefined;
}
