import { copyFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { normalizeBase } from './nitro-config.ts';

export interface StaticRedirectData {
  /** Astro `base` without trailing slash (`/` at root). */
  base: string;
  trailingSlash: 'always' | 'never' | 'ignore';
  buildFormat: 'file' | 'directory' | 'preserve';
  /** Base-less pathnames of prerendered pages, no trailing slash, `/` for the index. */
  pages: string[];
}

export interface StageInput {
  clientDir: string;
  stagedPagesDir: string;
  pages: { pathname: string }[];
  base: string;
  trailingSlash: StaticRedirectData['trailingSlash'];
  buildFormat: StaticRedirectData['buildFormat'];
}

const ERROR_PAGES = ['404', '500'];

export function normalizePagePath(pathname: string): string {
  const trimmed = pathname.replace(/^\/+|\/+$/g, '');
  return `/${trimmed}`;
}

export async function stageBuild(input: StageInput): Promise<StaticRedirectData> {
  await mkdir(input.stagedPagesDir, { recursive: true });
  for (const code of ERROR_PAGES) {
    const source = [join(input.clientDir, `${code}.html`), join(input.clientDir, code, 'index.html')].find(
      (f) => existsSync(f)
    );
    if (source) await copyFile(source, join(input.stagedPagesDir, `${code}.html`));
  }

  if (input.buildFormat !== 'directory') {
    // Only prerendered pages: an `.html` file copied from `public/` keeps one URL.
    for (const { pathname } of input.pages) {
      const name = normalizePagePath(pathname).slice(1);
      if (name === '' || name.endsWith('/index') || ERROR_PAGES.includes(name)) continue;
      const source = join(input.clientDir, `${name}.html`);
      const target = join(input.clientDir, name, 'index.html');
      if (!existsSync(source) || existsSync(target)) continue;
      await mkdir(dirname(target), { recursive: true });
      await copyFile(source, target);
    }
  }

  return {
    base: normalizeBase(input.base),
    trailingSlash: input.trailingSlash,
    buildFormat: input.buildFormat,
    pages: [...new Set(input.pages.map((p) => normalizePagePath(p.pathname)))],
  };
}
