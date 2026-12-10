import { afterEach, expect, test, vi } from 'vitest';
import { isNodePreset, resolveOptions } from '../../src/options.ts';

afterEach(() => vi.unstubAllEnvs());

test('defaults', () => {
  vi.stubEnv('NITRO_PRESET', '');
  expect(resolveOptions(undefined)).toEqual({
    preset: 'node-server',
    compatibilityDate: 'latest',
    bodySizeLimit: 1073741824,
    experimentalDisableStreaming: false,
    staticHeaders: false,
    nitro: {},
  });
});
test('0 and Infinity disable the body limit', () => {
  expect(resolveOptions({ bodySizeLimit: 0 }).bodySizeLimit).toBeUndefined();
  expect(resolveOptions({ bodySizeLimit: Infinity }).bodySizeLimit).toBeUndefined();
});
test('negative body limit throws', () => {
  expect(() => resolveOptions({ bodySizeLimit: -1 })).toThrow(/bodySizeLimit/);
});
test('NITRO_PRESET overrides the preset option', () => {
  vi.stubEnv('NITRO_PRESET', 'node-middleware');
  expect(resolveOptions({ nitroConfig: { preset: 'bun' } }).preset).toBe('node-middleware');
});
test('preset and compatibilityDate come from nitroConfig and leave it', () => {
  vi.stubEnv('NITRO_PRESET', '');
  const options = resolveOptions({
    nitroConfig: { preset: 'bun', compatibilityDate: '2026-01-01', traceDeps: ['sharp*'] },
  });
  expect(options.preset).toBe('bun');
  expect(options.compatibilityDate).toBe('2026-01-01');
  expect(options.nitro).toEqual({ traceDeps: ['sharp*'] });
});
test('top-level preset, compatibilityDate or nitro throws', () => {
  for (const key of ['preset', 'compatibilityDate', 'nitro']) {
    expect(() => resolveOptions({ [key]: 'x' } as never)).toThrow(
      new RegExp(`\`${key}\`.*not an adapter option`)
    );
  }
});
test('isNodePreset', () => {
  expect(['node', 'node-server', 'node_cluster', 'node-middleware'].every(isNodePreset)).toBe(true);
  expect(isNodePreset('bun')).toBe(false);
});
