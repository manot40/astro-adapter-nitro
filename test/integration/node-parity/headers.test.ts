// Ported from @astrojs/node test/headers.test.ts and errors.test.ts.
import { get, type IncomingMessage } from 'node:http';
import { once } from 'node:events';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { serveFixture } from '../helpers.ts';

type Served = Awaited<ReturnType<typeof serveFixture>>;

const cases: Array<[string, string, string[]]> = [
  ['/endpoints/simple', 'text/plain;charset=utf-8', []],
  ['/endpoints/astro-cookies-single', 'text/plain;charset=utf-8', ['from1=astro1']],
  ['/endpoints/astro-cookies-multi', 'text/plain;charset=utf-8', ['from1=astro1', 'from2=astro2']],
  ['/endpoints/response-cookies-single', 'text/plain;charset=utf-8', ['hello1=world1']],
  ['/endpoints/response-cookies-multi', 'text/plain;charset=utf-8', ['hello1=world1', 'hello2=world2']],
  ['/endpoints/kitchen-sink', 'text/plain;charset=utf-8', ['hello1=world1', 'hello2=world2']],
  [
    '/endpoints/astro-response-cookie-single',
    'text/plain;charset=utf-8',
    ['from1=response1', 'from1=astro1'],
  ],
  [
    '/endpoints/astro-response-cookie-multi',
    'text/plain;charset=utf-8',
    ['from1=response1', 'from2=response2', 'from3=astro1', 'from4=astro2'],
  ],
  ['/endpoints/response-empty-headers-object', 'text/plain;charset=UTF-8', []],
  ['/endpoints/response-undefined-headers-object', 'text/plain;charset=UTF-8', []],
  ['/astro/component-astro-cookies-single', 'text/html', ['from1=astro1']],
  ['/astro/component-astro-cookies-multi', 'text/html', ['from1=astro1', 'from2=astro2']],
  ['/astro/component-response-cookies-single', 'text/html', ['from1=value1']],
  ['/astro/component-response-cookies-multi', 'text/html', ['from1=value1', 'from2=value2']],
  ['/astro/component-astro-response-cookie-single', 'text/html', ['from1=response1', 'from1=astro1']],
  [
    '/astro/component-astro-response-cookie-multi',
    'text/html',
    ['from1=response1', 'from2=response2', 'from3=astro1', 'from4=astro2'],
  ],
];

describe('Node Adapter Headers', () => {
  describe('streaming', () => {
    let s: Served;
    beforeAll(async () => {
      s = await serveFixture('node/headers', { output: 'server' }, {}, 'streaming');
    });
    afterAll(() => s?.stop());

    for (const [path, type, cookies] of cases) {
      test(path, async () => {
        const res = await s.fetch(path);
        // srvx spells a default content type `text/plain; charset=utf-8`; same value.
        expect(res.headers.get('content-type')?.toLowerCase().replace(/;\s*/g, ';')).toBe(type.toLowerCase());
        expect(res.headers.getSetCookie()).toEqual(cookies);
        if (path === '/endpoints/simple') expect(res.headers.get('x-hello')).toBe('world');
        if (path === '/endpoints/kitchen-sink') {
          expect(res.headers.get('x-single')).toBe('single');
          expect(res.headers.get('x-triple')).toBe('one, two, three');
        }
      });
    }

    test('sends several chunks', async () => {
      const res = await s.fetch('/astro/component-simple');
      expect(await res.text()).toMatch(/<p>hello world<\/p>/);
      expect(res.headers.get('transfer-encoding')).toBe('chunked');
      expect(res.headers.get('content-length')).toBeNull();
    });
  });

  describe('without streaming', () => {
    let s: Served;
    beforeAll(async () => {
      s = await serveFixture(
        'node/headers',
        { output: 'server' },
        { experimentalDisableStreaming: true },
        'no-streaming'
      );
    });
    afterAll(() => s?.stop());

    test('sends a single chunk', async () => {
      const res = await s.fetch('/astro/component-simple');
      const body = Buffer.from(await res.arrayBuffer());
      expect(body.toString()).toMatch(/<p>hello world<\/p>/);
      expect(res.headers.get('transfer-encoding')).toBeNull();
      expect(res.headers.get('content-length')).toBe(String(body.byteLength));
    });
  });
});

describe('Errors', () => {
  let s: Served;
  beforeAll(async () => {
    s = await serveFixture('node/errors', { output: 'server' });
  });
  afterAll(() => s?.stop());

  for (const page of ['in-stream', 'generator']) {
    test(`terminates the response when ${page} fails during rendering`, async () => {
      const request = get(`${s.url}/${page}`);
      const [response] = (await once(request, 'response')) as [IncomingMessage];
      expect(response.statusCode).toBe(200);
      let body = '';
      let error: NodeJS.ErrnoException | undefined;
      try {
        for await (const chunk of response) body += chunk;
      } catch (e) {
        error = e as NodeJS.ErrnoException;
      }
      expect(error?.code).toBe('ECONNRESET');
      expect(body.endsWith('Internal server error'), body).toBe(true);
      expect(response.complete).toBe(false);
    });
  }
});
