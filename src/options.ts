import { AstroError } from 'astro/errors';
import type { ResolvedOptions, UserOptions } from './types.ts';

const DEFAULT_BODY_SIZE_LIMIT = 1024 * 1024 * 1024;
const NODE_PRESETS = new Set(['node', 'node-server', 'node-cluster', 'node-middleware']);

export function isNodePreset(preset: string): boolean {
  return NODE_PRESETS.has(preset.replaceAll('_', '-'));
}

export function resolveOptions(user: UserOptions | undefined): ResolvedOptions {
  const limit = user?.bodySizeLimit ?? DEFAULT_BODY_SIZE_LIMIT;
  if (Number.isNaN(limit) || limit < 0) {
    throw new AstroError(
      `Invalid bodySizeLimit for astro-adapter-nitro: ${limit}.`,
      'Use a positive number of bytes, or 0 / Infinity to disable the limit.',
    );
  }
  return {
    preset: process.env.NITRO_PRESET || user?.preset || 'node-server',
    compatibilityDate: user?.compatibilityDate ?? 'latest',
    bodySizeLimit: limit === 0 || limit === Infinity ? undefined : limit,
    experimentalDisableStreaming: user?.experimentalDisableStreaming ?? false,
    staticHeaders: user?.staticHeaders ?? false,
    nitro: user?.nitro ?? {},
  };
}
