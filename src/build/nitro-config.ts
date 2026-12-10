import { join } from 'node:path';
import type { NitroConfig } from 'nitro/types';
import type { ResolvedOptions } from '../types.ts';

const IMMUTABLE_MAX_AGE = 31536000;
/** Dotfiles are not served, except under `.well-known`, as in `@astrojs/node`. */
export const DOTFILE_IGNORE = ['**/.!(well-known)', '**/.!(well-known)/**'];

export interface AstroBuildContext {
  root: string;
  /** Astro `base`, e.g. `/` or `/docs`. */
  base: string;
  /** Astro's built server entry (`dist/server/entry.mjs`). */
  serverEntry: string;
  /** Astro's client output (`dist/client`). */
  clientDir: string;
  /** Absolute path of the adapter's Nitro runtime plugin. */
  nitroPlugin: string;
  /** Astro `build.assets`, the folder of hashed assets (`_astro`). */
  assetsDir: string;
  staticHeaders: Array<{ pathname: string; headers: Array<{ key: string; value: string }> }>;
}

/** `/docs/` → `/docs`, `/` stays `/`. */
export function normalizeBase(base: string): string {
  const withSlash = base.startsWith('/') ? base : `/${base}`;
  return withSlash.length > 1 ? withSlash.replace(/\/+$/, '') : withSlash;
}

export function joinURL(base: string, path: string): string {
  return `${normalizeBase(base).replace(/\/$/, '')}/${path.replace(/^\/+/, '')}`;
}

/**
 * The request paths that serve a prerendered page: its clean URL under `base`, and
 * the `.html` files it may be requested by.
 */
export function pagePaths(base: string, pathname: string): string[] {
  const prefix = normalizeBase(base) === '/' ? '' : normalizeBase(base);
  const page = pathname.replace(/^\/*/, '/').replace(/\/+$/, '');
  if (page === '') return [prefix || '/', `${prefix}/index.html`];
  return [`${prefix}${page}`, `${prefix}${page}/index.html`, `${prefix}${page}.html`];
}

/**
 * Whether the output serves static files itself. `node-middleware` does not (the host
 * server does, as with `@astrojs/node` middleware mode), so the adapter's static
 * redirects would point at pages it cannot serve.
 */
export function servesStatic(options: ResolvedOptions): boolean {
  if (options.nitro.serveStatic === false) return false;
  return options.preset.replaceAll('_', '-') !== 'node-middleware';
}

export function createNitroConfig(options: ResolvedOptions, ctx: AstroBuildContext): NitroConfig {
  const user = options.nitro;
  const base = normalizeBase(ctx.base);

  const headerRules: NonNullable<NitroConfig['routeRules']> = {};
  for (const { pathname, headers } of ctx.staticHeaders) {
    const csp = headers.find((h) => h.key.toLowerCase() === 'content-security-policy');
    if (!csp) continue;
    for (const path of pagePaths(base, pathname)) {
      headerRules[path] = { headers: { 'Content-Security-Policy': csp.value } };
    }
  }
  const routeRules: NonNullable<NitroConfig['routeRules']> = { ...user.routeRules };
  for (const [path, rule] of Object.entries(headerRules)) {
    const existing = routeRules[path] ?? {};
    routeRules[path] = { ...existing, headers: { ...(existing as any).headers, ...rule.headers } };
  }

  return {
    ...user,
    rootDir: ctx.root,
    dev: false,
    preset: options.preset,
    compatibilityDate: options.compatibilityDate as NitroConfig['compatibilityDate'],
    serverEntry: { handler: ctx.serverEntry },
    publicAssets: [
      { dir: ctx.clientDir, baseURL: base, fallthrough: true, ignore: DOTFILE_IGNORE },
      {
        dir: join(ctx.clientDir, ctx.assetsDir),
        baseURL: joinURL(base, ctx.assetsDir),
        maxAge: IMMUTABLE_MAX_AGE,
      },
      ...(user.publicAssets ?? []),
    ],
    plugins: [...(servesStatic(options) ? [ctx.nitroPlugin] : []), ...(user.plugins ?? [])],
    routeRules,
  };
}
