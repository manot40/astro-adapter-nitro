import type { AstroConfig } from 'astro';
import type { RuntimeConfig } from './types.ts';

const VIRTUAL_CONFIG_ID = 'virtual:astro-adapter-nitro:config';
const RESOLVED_VIRTUAL_CONFIG_ID = `\0${VIRTUAL_CONFIG_ID}`;
const SERVER_ENVIRONMENTS = ['ssr', 'prerender', 'astro'];

type VitePlugin = NonNullable<AstroConfig['vite']['plugins']>[number];

/**
 * Serves the adapter's runtime options to the server entry, and leaves the Nitro
 * virtual `#astro-adapter-nitro/*` imports for Nitro's own build to resolve.
 */
export function createConfigPlugin(config: RuntimeConfig): VitePlugin {
  return {
    name: VIRTUAL_CONFIG_ID,
    configEnvironment(environmentName: string) {
      if (SERVER_ENVIRONMENTS.includes(environmentName)) {
        return { resolve: { noExternal: ['astro-adapter-nitro'] } };
      }
    },
    resolveId: {
      filter: { id: /^(virtual:astro-adapter-nitro:config|#astro-adapter-nitro\/.*)$/ },
      handler(id: string) {
        if (id === VIRTUAL_CONFIG_ID) return RESOLVED_VIRTUAL_CONFIG_ID;
        return { id, external: true };
      },
    },
    load: {
      filter: { id: new RegExp(`^${RESOLVED_VIRTUAL_CONFIG_ID}$`) },
      handler() {
        return Object.entries(config)
          .map(([k, v]) => `export const ${k} = ${JSON.stringify(v ?? null)} ?? undefined;`)
          .join('\n');
      },
    },
  } as VitePlugin;
}
