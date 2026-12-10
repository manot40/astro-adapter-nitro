import type { NitroConfig } from 'nitro/types';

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
