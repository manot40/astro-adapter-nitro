const PAGES: Array<[RegExp, string]> = [
  [/\/404(\.html|\/index\.html)$/, '404.html'],
  [/\/500(\.html|\/index\.html)$/, '500.html'],
];

/** `prerenderedErrorPageFetch` for Astro, reading staged pages instead of the network. */
export function createErrorPageFetch(read: (key: string) => Promise<string | null | undefined>) {
  return async (url: string): Promise<Response> => {
    const { pathname } = new URL(url);
    const key = PAGES.find(([pattern]) => pattern.test(pathname))?.[1];
    if (key) {
      const html = await read(key).catch(() => null);
      if (html != null) {
        return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8' } });
      }
    }
    return new Response(null, { status: 404 });
  };
}
