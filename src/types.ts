import type { NitroConfig } from 'nitro/types';
import type { StaticRedirectData } from './build/stage.ts';

export interface UserOptions {
  /** Max request body in bytes on Node presets. Defaults to 1 GiB; `0` or `Infinity` disables it. */
  bodySizeLimit?: number;
  /** Render pages without streaming. */
  experimentalDisableStreaming?: boolean;
  /** Send the CSP headers of prerendered pages as Nitro route rule headers. */
  staticHeaders?: boolean;
  /** Nitro config, merged over what the adapter sets. */
  nitroConfig?: NitroConfig;
}

export interface ResolvedOptions {
  preset: string;
  compatibilityDate: NonNullable<NitroConfig['compatibilityDate']>;
  /** `undefined` means no limit. */
  bodySizeLimit: number | undefined;
  experimentalDisableStreaming: boolean;
  staticHeaders: boolean;
  /** `nitroConfig` without `preset` and `compatibilityDate`, which are resolved above. */
  nitro: NitroConfig;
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
