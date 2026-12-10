import type { NitroConfig } from 'nitro/types';
import type { StaticRedirectData } from './build/stage.ts';

export interface UserOptions {
  /** Nitro preset. Defaults to `node-server`; the `NITRO_PRESET` env var wins. */
  preset?: string;
  /** Nitro compatibility date. Defaults to `'latest'`. */
  compatibilityDate?: string;
  /** Max request body in bytes on Node presets. Defaults to 1 GiB; `0` or `Infinity` disables it. */
  bodySizeLimit?: number;
  /** Render pages without streaming. */
  experimentalDisableStreaming?: boolean;
  /** Send the CSP headers of prerendered pages as Nitro route rule headers. */
  staticHeaders?: boolean;
  /** Extra Nitro config, merged over what the adapter sets. */
  nitro?: NitroConfig;
}

export interface ResolvedOptions extends Required<Omit<UserOptions, 'nitro' | 'bodySizeLimit'>> {
  nitro: NitroConfig;
  /** `undefined` means no limit. */
  bodySizeLimit: number | undefined;
}

/** Values written into `virtual:astro-adapter-nitro:config`. */
export interface RuntimeConfig {
  bodySizeLimit: number | undefined;
  experimentalDisableStreaming: boolean;
  port: number;
}

/** `<outDir>/astro-adapter-nitro.json`, written by the build and read by `astro preview`. */
export interface OutputInfo {
  outputDir: string;
  rootDir: string;
  /** Present when the output serves static files and applies trailing-slash redirects. */
  staticRedirects?: StaticRedirectData;
}
