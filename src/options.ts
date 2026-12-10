import { AstroError } from 'astro/errors';
import type { ResolvedOptions, UserOptions } from './types.ts';

const DEFAULT_BODY_SIZE_LIMIT = 1024 * 1024 * 1024;
const NODE_PRESETS = new Set(['node', 'node-server', 'node-cluster', 'node-middleware']);
/** Top-level options of 0.1.x that now live in `nitroConfig`. */
const MOVED_OPTIONS = ['preset', 'compatibilityDate', 'nitro'];

export function isNodePreset(preset: string): boolean {
  return NODE_PRESETS.has(preset.replaceAll('_', '-'));
}

export function resolveOptions(user: UserOptions | undefined): ResolvedOptions {
  const moved = MOVED_OPTIONS.filter((key) => user && key in user);
  if (moved.length > 0) {
    throw new AstroError(
      `astro-adapter-nitro: ${moved.map((key) => `\`${key}\``).join(', ')} is not an adapter option.`,
      'Set preset and compatibilityDate inside nitroConfig, and pass other Nitro options as nitroConfig too: nitro({ nitroConfig: { preset: "node-middleware" } }).'
    );
  }
  const { preset, compatibilityDate, ...nitro } = user?.nitroConfig ?? {};
  const limit = user?.bodySizeLimit ?? DEFAULT_BODY_SIZE_LIMIT;
  if (Number.isNaN(limit) || limit < 0) {
    throw new AstroError(
      `Invalid bodySizeLimit for astro-adapter-nitro: ${limit}.`,
      'Use a positive number of bytes, or 0 / Infinity to disable the limit.'
    );
  }
  return {
    preset: process.env.NITRO_PRESET || preset || 'node-server',
    compatibilityDate: compatibilityDate ?? 'latest',
    bodySizeLimit: limit === 0 || limit === Infinity ? undefined : limit,
    experimentalDisableStreaming: user?.experimentalDisableStreaming ?? false,
    staticHeaders: user?.staticHeaders ?? false,
    nitro,
  };
}
