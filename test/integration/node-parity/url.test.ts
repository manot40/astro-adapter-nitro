// Ported from @astrojs/node test/url.test.ts. The page prints `Astro.url.href`.
// Skipped: "return https when secure" (needs a TLS listener).
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { rawGet, serveFixture } from '../helpers.ts';

type Served = Awaited<ReturnType<typeof serveFixture>>;

describe('URL', () => {
  let s: Served;
  beforeAll(async () => {
    s = await serveFixture('node/url', { output: 'server' });
  });
  afterAll(() => s?.stop());

  const href = async (headers: Record<string, string>) =>
    (await rawGet(s.url, '/', headers)).body.match(/<body>([\s\S]*?)<\/body>/)?.[1]?.trim() ?? '';

  test('return http when non-secure', async () => {
    const h = await href({});
    expect(h.startsWith('http:')).toBe(true);
  });
  test('return http when the X-Forwarded-Proto header is set to http', async () => {
    expect((await href({ 'x-forwarded-proto': 'http' })).startsWith('http:')).toBe(true);
  });
  test('return https when the X-Forwarded-Proto header is set to https', async () => {
    expect((await href({ 'x-forwarded-proto': 'https', host: 'localhost:3000' })).startsWith('https:')).toBe(
      true
    );
  });
  test('includes forwarded host and port in the url', async () => {
    expect(
      await href({
        'x-forwarded-proto': 'https',
        'x-forwarded-host': 'abc.xyz',
        'x-forwarded-port': '444',
        host: 'localhost:3000',
      })
    ).toBe('https://abc.xyz:444/');
  });
  test('accepts port in forwarded host and forwarded port', async () => {
    expect(
      await href({
        'x-forwarded-proto': 'https',
        'x-forwarded-host': 'abc.xyz:444',
        'x-forwarded-port': '444',
      })
    ).toBe('https://abc.xyz:444/');
  });
  test('ignores X-Forwarded-Host that is not allowed', async () => {
    expect(
      await href({
        'x-forwarded-proto': 'https',
        'x-forwarded-host': 'malicious.example.com',
        host: 'legitimate.example.com',
      })
    ).toBe('https://legitimate.example.com/');
  });
  test('rejects Host when it does not match allowedDomains', async () => {
    expect(new URL(await href({ host: 'attacker.example.net' })).hostname).toBe('localhost');
  });
  test('rejects port in forwarded host when port not in allowedDomains', async () => {
    expect(
      await href({ 'x-forwarded-proto': 'https', 'x-forwarded-host': 'abc.xyz:8080', host: 'localhost:3000' })
    ).toBe('https://localhost:3000/');
  });
  test('rejects empty X-Forwarded-Host with allowedDomains configured', async () => {
    expect(
      await href({ 'x-forwarded-proto': 'https', 'x-forwarded-host': '', host: 'legitimate.example.com' })
    ).toBe('https://legitimate.example.com/');
  });
  test('rejects X-Forwarded-Host with path injection attempt', async () => {
    expect(
      await href({
        'x-forwarded-proto': 'https',
        'x-forwarded-host': 'example.com/admin',
        host: 'localhost:3000',
      })
    ).toBe('https://localhost:3000/');
  });
});
