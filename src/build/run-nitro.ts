import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import type { AstroIntegrationLogger } from 'astro';
import { build, copyPublicAssets, createNitro, prepare } from 'nitro/builder';
import type { NitroConfig } from 'nitro/types';
import type { StaticRedirectData } from './stage.ts';

export const STATIC_VIRTUAL_ID = '#astro-adapter-nitro/static';

async function readErrorPages(stagedPagesDir: string): Promise<Record<string, string>> {
  const pages: Record<string, string> = {};
  for (const name of ['404.html', '500.html']) {
    const html = await readFile(join(stagedPagesDir, name), 'utf8').catch(() => undefined);
    if (html !== undefined) pages[name] = html;
  }
  return pages;
}

export async function runNitroBuild(
  config: NitroConfig,
  staticData: StaticRedirectData,
  stagedPagesDir: string,
  logger: AstroIntegrationLogger,
): Promise<{ outputDir: string }> {
  const errorPages = await readErrorPages(stagedPagesDir);
  const nitro = await createNitro({
    ...config,
    virtual: {
      ...config.virtual,
      [STATIC_VIRTUAL_ID]: [
        `export default ${JSON.stringify(staticData)};`,
        `export const errorPages = ${JSON.stringify(errorPages)};`,
      ].join('\n'),
    },
  });
  // Astro already copied `public/` into its client output; Nitro would add it again
  // at `/`, outside Astro's `base`.
  const astroPublicDir = resolve(nitro.options.rootDir, 'public');
  const userDirs = new Set((config.publicAssets ?? []).map((a) => resolve(nitro.options.rootDir, a.dir)));
  nitro.options.publicAssets = nitro.options.publicAssets.filter(
    (asset) => asset.dir !== astroPublicDir || userDirs.has(asset.dir),
  );
  try {
    logger.info(`Building Nitro output with preset ${nitro.options.preset}`);
    await prepare(nitro);
    await copyPublicAssets(nitro);
    await build(nitro);
    return { outputDir: nitro.options.output.dir };
  } finally {
    await nitro.close();
  }
}
