import { join } from 'node:path';
import type { NitroConfig } from 'nitro/types';
import type { ResolvedOptions } from '../types.ts';

export const PAGES_ASSET_BASE = 'astro-adapter-nitro-pages';
const IMMUTABLE_MAX_AGE = 31536000;

export interface AstroBuildContext {
  root: string;
  /** Astro `base`, e.g. `/` or `/docs`. */
  base: string;
  /** Astro's built server entry (`dist/server/entry.mjs`). */
  serverEntry: string;
  /** Astro's client output (`dist/client`). */
  clientDir: string;
  /** Folder holding the staged `404.html` / `500.html`. */
  stagedPagesDir: string;
  /** Absolute path of the adapter's Nitro runtime plugin. */
  nitroPlugin: string;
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

export function createNitroConfig(options: ResolvedOptions, ctx: AstroBuildContext): NitroConfig {
  const user = options.nitro;
  const base = normalizeBase(ctx.base);

  const headerRules: NonNullable<NitroConfig['routeRules']> = {};
  for (const { pathname, headers } of ctx.staticHeaders) {
    const csp = headers.find((h) => h.key.toLowerCase() === 'content-security-policy');
    if (csp) headerRules[pathname] = { headers: { 'Content-Security-Policy': csp.value } };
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
    noPublicDir: true,
    publicAssets: [
      { dir: ctx.clientDir, baseURL: base },
      { dir: join(ctx.clientDir, '_astro'), baseURL: joinURL(base, '_astro'), maxAge: IMMUTABLE_MAX_AGE },
      ...(user.publicAssets ?? []),
    ],
    serverAssets: [{ baseName: PAGES_ASSET_BASE, dir: ctx.stagedPagesDir }, ...(user.serverAssets ?? [])],
    plugins: [ctx.nitroPlugin, ...(user.plugins ?? [])],
    routeRules,
  };
}
