# astro-adapter-nitro

An Astro adapter that builds your site into a [Nitro v3](https://nitro.build) output, so it can deploy through any Nitro preset and run next to other Nitro apps.

On the Node presets it aims for feature parity with `@astrojs/node`. The relevant parts of `@astrojs/node`'s own test suite are ported in `test/integration/node-parity/`.

> Status: in development, not yet published. Requires `astro@^7.4.14` and `nitro@^3.0.261103-rc` (a Nitro release candidate).

## Install

```bash
pnpm add astro-adapter-nitro nitro
```

```js
// astro.config.mjs
import { defineConfig } from 'astro/config';
import nitro from 'astro-adapter-nitro';

export default defineConfig({
  output: 'server',
  adapter: nitro(),
});
```

`astro build` builds your site as usual, then runs Nitro's build. The output goes to Nitro's output folder (`.output` by default).

```bash
node .output/server/index.mjs
```

## Options

| Option                         | Default              |                                                                                                                             |
| ------------------------------ | -------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `preset`                       | `'node-server'`      | Any Nitro preset. The `NITRO_PRESET` environment variable wins.                                                             |
| `compatibilityDate`            | `'latest'`           | Nitro's compatibility date.                                                                                                 |
| `bodySizeLimit`                | `1073741824` (1 GiB) | Maximum request body in bytes on Node presets. `0` or `Infinity` turns it off.                                              |
| `experimentalDisableStreaming` | `false`              | Render pages in one chunk instead of streaming.                                                                             |
| `staticHeaders`                | `false`              | Send the CSP headers of prerendered pages (needs `security.csp`).                                                           |
| `nitro`                        | `{}`                 | Extra Nitro config, merged over what the adapter sets. Use it for `traceDeps`, `serverDir`, route rules, storage and so on. |

## From `@astrojs/node`

| `@astrojs/node`                                         | `astro-adapter-nitro`                                                                                |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `mode: 'standalone'`                                    | `preset: 'node-server'` (default), or `node-cluster`                                                 |
| `mode: 'middleware'`, `handler(req, res, next, locals)` | `preset: 'node-middleware'`, `middleware(req, res)` from `.output/server/index.mjs`                  |
| `PORT`, `HOST`                                          | `PORT`/`NITRO_PORT`, `HOST`/`NITRO_HOST`                                                             |
| `SERVER_CERT_PATH`, `SERVER_KEY_PATH`                   | `NITRO_SSL_CERT`, `NITRO_SSL_KEY`                                                                    |
| `ASTRO_NODE_AUTOSTART`, `startServer()`                 | Not available. Use `node-middleware` to mount the site in your own server.                           |
| `dist/client` served by the adapter                     | Nitro public assets in `.output/public` (`node-middleware` does not serve them: serve them yourself) |
| Sessions default to the filesystem                      | Same on Node presets. Other presets need `session.driver`.                                           |
| Node image endpoint                                     | Astro's generic image endpoint                                                                       |

Differences you may notice:

- **Unknown paths render `404.astro` in middleware mode.** `@astrojs/node` called `next()` instead.
- **No Express `locals`.** `middleware(req, res)` takes no `next` or `locals`.
- **A path outside `base` gets the 404 page.** `@astrojs/node` also served the index at `/` when `base` was set.
- **A malformed path (`/%E0%A4%A`) is rejected by Nitro's HTTP layer** with a 400 and a JSON body, not the plain-text `Bad request.`.
- **A default `Content-Type` is spelled `text/plain; charset=utf-8`**, with a space.
- **On Node presets Astro reads the raw Node request**, as `@astrojs/node` does (for its `allowedDomains`, body limit and client address handling). A Nitro route rule `rewrite` or a Nitro middleware that reads the body does not change what Astro sees.

## Native and runtime-loaded packages

Nitro bundles your server code and traces the packages it cannot bundle. Packages loaded by a computed name (for example libsql's platform binary) must be listed:

```js
adapter: nitro({
  nitro: { traceDeps: ['sharp*', '@libsql/*', 'libsql*'] },
}),
```

## Nitro routes in dev

Set `nitro.serverDir` to use Nitro's own routes (`server/routes/**`) next to Astro. They are built into production and, during `astro dev`, served by a Nitro dev server for any request that matches a Nitro route.

```js
adapter: nitro({ nitro: { serverDir: './server' } }),
```

A Nitro catch-all route (`routes/[...].ts`) takes every request, in dev (including Vite's own) and in production.

## Development

```bash
pnpm install
pnpm build
pnpm test
```

## License

MIT
