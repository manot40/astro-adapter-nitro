import { createRequest } from 'node-mocks-http';
import { expect, test } from 'vitest';
import { toAstroRequest } from '../../src/runtime/request.ts';

function srvxRequest(headers: Record<string, string>) {
  const nodeReq = createRequest({
    method: 'GET',
    url: '/ssr',
    headers: { host: 'localhost:4321', ...headers },
  });
  (nodeReq as any).socket = { remoteAddress: '10.0.0.1', encrypted: false };
  const request = new Request('http://localhost:4321/ssr') as any;
  request.runtime = { name: 'node', node: { req: nodeReq } };
  return request as Request;
}

const opts = { allowedDomains: [{ hostname: 'example.com' }], bodySizeLimit: undefined, port: 4321 };

test('node path validates Host against allowedDomains', () => {
  const evil = toAstroRequest(srvxRequest({ host: 'evil.com' }), opts);
  expect(new URL(evil.request.url).hostname).toBe('localhost');
  const good = toAstroRequest(srvxRequest({ host: 'example.com' }), opts);
  expect(new URL(good.request.url).hostname).toBe('example.com');
  // The client address travels on the Astro request itself on this path.
  expect(good.clientAddress).toBeUndefined();
});

test('node path trusts X-Forwarded-For only behind an allowed host', () => {
  const sym = Object.getOwnPropertySymbols;
  const addr = (r: Request) =>
    sym(r)
      .map((s) => (r as any)[s])
      .find((v) => typeof v === 'string');
  expect(
    addr(toAstroRequest(srvxRequest({ host: 'example.com', 'x-forwarded-for': '9.9.9.9' }), opts).request)
  ).toBe('9.9.9.9');
  expect(
    addr(toAstroRequest(srvxRequest({ host: 'evil.com', 'x-forwarded-for': '9.9.9.9' }), opts).request)
  ).toBe('10.0.0.1');
});

test('web path passes through', () => {
  const request = new Request('http://localhost/x') as any;
  request.ip = '1.2.3.4';
  const result = toAstroRequest(request, opts);
  expect(result.request).toBe(request);
  expect(result.clientAddress).toBe('1.2.3.4');
});
