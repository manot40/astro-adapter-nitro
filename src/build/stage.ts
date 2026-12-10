import { copyFile, mkdir, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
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

async function listHtml(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true });
  return entries
    .filter((e) => e.isFile() && e.name.endsWith('.html'))
    .map((e) => join(e.parentPath, e.name));
}

export async function stageBuild(input: StageInput): Promise<StaticRedirectData> {
  await mkdir(input.stagedPagesDir, { recursive: true });
  for (const code of ERROR_PAGES) {
    const source = [join(input.clientDir, `${code}.html`), join(input.clientDir, code, 'index.html')].find((f) =>
      existsSync(f),
    );
    if (source) await copyFile(source, join(input.stagedPagesDir, `${code}.html`));
  }

  if (input.buildFormat !== 'directory' && existsSync(input.clientDir)) {
    for (const file of await listHtml(input.clientDir)) {
      const rel = relative(input.clientDir, file).split(sep).join('/');
      if (rel.startsWith('_astro/')) continue;
      const name = rel.slice(0, -'.html'.length);
      if (name === 'index' || name.endsWith('/index') || ERROR_PAGES.includes(name)) continue;
      const target = join(input.clientDir, name, 'index.html');
      if (existsSync(target)) continue;
      await mkdir(dirname(target), { recursive: true });
      await copyFile(file, target);
    }
  }

  return {
    base: normalizeBase(input.base),
    trailingSlash: input.trailingSlash,
    buildFormat: input.buildFormat,
    pages: [...new Set(input.pages.map((p) => normalizePagePath(p.pathname)))],
  };
}
