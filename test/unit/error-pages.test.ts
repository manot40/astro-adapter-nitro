import { expect, test, vi } from 'vitest';
import { createErrorPageFetch } from '../../src/runtime/error-pages.ts';

test('serves a stored 404 page for both URL shapes', async () => {
  const fetchPage = createErrorPageFetch(async (key) => (key === '404.html' ? '<h1>gone</h1>' : null));
  for (const url of ['http://x/404.html', 'http://x/docs/404/index.html']) {
    const res = await fetchPage(url);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('text/html; charset=utf-8');
    expect(await res.text()).toBe('<h1>gone</h1>');
  }
});

test('missing key is a 404 response', async () => {
  const res = await createErrorPageFetch(async () => null)('http://x/500.html');
  expect(res.status).toBe(404);
});

test('other paths are not read', async () => {
  const read = vi.fn(async () => 'x');
  const res = await createErrorPageFetch(read)('http://x/foo.html');
  expect(res.status).toBe(404);
  expect(read).not.toHaveBeenCalled();
});

test('a failing read is a 404 response', async () => {
  const res = await createErrorPageFetch(async () => {
    throw new Error('no storage');
  })('http://x/404.html');
  expect(res.status).toBe(404);
});
