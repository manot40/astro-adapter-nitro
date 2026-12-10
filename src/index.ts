import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AstroAdapter, AstroConfig, AstroIntegration, RouteToHeaders } from 'astro';
import { sessionDrivers } from 'astro/config';
import { createNitroConfig, servesStatic, type AstroBuildContext } from './build/nitro-config.ts';
import { runNitroBuild } from './build/run-nitro.ts';
import { stageBuild } from './build/stage.ts';
import { setupNitroDev } from './dev/nitro-dev.ts';
import { isNodePreset, resolveOptions } from './options.ts';
import type { OutputInfo, ResolvedOptions, UserOptions } from './types.ts';
import { createConfigPlugin } from './vite-plugin-config.ts';

export type { UserOptions as Options } from './types.ts';

const NAME = 'astro-adapter-nitro';
export const OUTPUT_INFO_FILE = 'astro-adapter-nitro.json';

export function getAdapter(options: Pick<ResolvedOptions, 'staticHeaders'>): AstroAdapter {
  return {
    name: NAME,
    entrypointResolution: 'auto',
    serverEntrypoint: `${NAME}/server`,
    previewEntrypoint: `${NAME}/preview`,
    adapterFeatures: {
      buildOutput: 'server',
      middlewareMode: 'classic',
      staticHeaders: options.staticHeaders,
    },
    supportedAstroFeatures: {
      hybridOutput: 'stable',
      staticOutput: 'stable',
      serverOutput: 'stable',
      sharpImageService: 'stable',
      i18nDomains: 'experimental',
      envGetSecret: 'stable',
    },
  } as AstroAdapter;
}

function staticHeadersFrom(routeToHeaders: RouteToHeaders | undefined, csp: unknown): AstroBuildContext['staticHeaders'] {
  if (!routeToHeaders || !csp) return [];
  const result: AstroBuildContext['staticHeaders'] = [];
  for (const [pathname, { headers }] of routeToHeaders.entries()) {
    const value = headers.get('Content-Security-Policy');
    if (value) result.push({ pathname, headers: [{ key: 'Content-Security-Policy', value }] });
  }
  return result;
}

export default function createIntegration(userOptions?: UserOptions): AstroIntegration {
  const options = resolveOptions(userOptions);
  let config: AstroConfig | undefined;
  let routeToHeaders: RouteToHeaders | undefined;

  return {
    name: NAME,
    hooks: {
      'astro:config:setup': ({ updateConfig, config: initial, logger, command }) => {
        let session = initial.session;
        if (session !== false && !session?.driver) {
          if (isNodePreset(options.preset)) {
            logger.info('Enabling sessions with filesystem storage');
            const absBase = fileURLToPath(new URL('sessions', initial.cacheDir));
            const base =
              command === 'dev'
                ? absBase
                : path.relative(fileURLToPath(initial.root), absBase).split(path.sep).join('/');
            session = { driver: sessionDrivers.fsLite({ base }), cookie: session?.cookie, ttl: session?.ttl };
          } else if (session) {
            logger.warn(`Sessions need a driver on preset ${options.preset}. Set session.driver in your Astro config.`);
          }
        }

        updateConfig({
          build: { redirects: false },
          image: {
            endpoint: {
              route: initial.image.endpoint.route ?? '_image',
              entrypoint:
                initial.image.endpoint.entrypoint ??
                (command === 'dev' ? 'astro/assets/endpoint/dev' : 'astro/assets/endpoint/generic'),
            },
          },
          session,
          vite: {
            plugins: [
              createConfigPlugin({
                bodySizeLimit: options.bodySizeLimit,
                experimentalDisableStreaming: options.experimentalDisableStreaming,
                port: initial.server.port,
              }),
            ],
          },
        } as Parameters<typeof updateConfig>[0]);
      },
      'astro:config:done': ({ setAdapter, config: done }) => {
        config = done;
        setAdapter(getAdapter(options));
      },
      'astro:server:setup': async ({ server, logger }) => {
        if (!config) return;
        await setupNitroDev(server, options, fileURLToPath(config.root), logger);
      },
      'astro:build:generated': ({ routeToHeaders: headers }) => {
        routeToHeaders = headers;
      },
      'astro:build:done': async ({ pages, logger }) => {
        if (!config) return;
        const root = fileURLToPath(config.root);
        const clientDir = fileURLToPath(config.build.client);
        const serverDir = fileURLToPath(config.build.server);
        const stagedPagesDir = fileURLToPath(new URL('astro-adapter-nitro/pages/', config.cacheDir));

        const staticData = await stageBuild({
          clientDir,
          stagedPagesDir,
          pages,
          base: config.base,
          trailingSlash: config.trailingSlash,
          buildFormat: config.build.format,
        });
        const nitroConfig = createNitroConfig(options, {
          root,
          base: config.base,
          serverEntry: path.join(serverDir, config.build.serverEntry || 'entry.mjs'),
          clientDir,
          nitroPlugin: fileURLToPath(new URL('./runtime/nitro-plugin.mjs', import.meta.url)),
          assetsDir: config.build.assets,
          staticHeaders: options.staticHeaders ? staticHeadersFrom(routeToHeaders, config.security.csp) : [],
        });
        const { outputDir } = await runNitroBuild(nitroConfig, staticData, stagedPagesDir, logger);
        const info: OutputInfo = {
          outputDir,
          rootDir: root,
          staticRedirects: servesStatic(options) ? staticData : undefined,
        };
        await writeFile(new URL(OUTPUT_INFO_FILE, config.outDir), JSON.stringify(info));
        logger.info(`Nitro output written to ${path.relative(root, outputDir) || outputDir}`);
      },
    },
  };
}
