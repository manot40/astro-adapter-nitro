import { existsSync } from 'node:fs';
import { expect, test } from 'vitest';
import { buildFixture } from './helpers.ts';

test('bun preset builds', async () => {
  const { outputDir } = await buildFixture('basic', { nitroConfig: { preset: 'bun' } }, 'bun');
  expect(existsSync(`${outputDir}/server/index.mjs`)).toBe(true);
});
