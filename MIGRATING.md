# Migrating from `@astrojs/node`

On Node, `astro-adapter-nitro` aims to behave like `@astrojs/node`. Most sites only need to change the adapter import and how they start the server.

## Change the config

```diff
- import node from '@astrojs/node';
+ import nitro from 'astro-adapter-nitro';

  export default defineConfig({
    output: 'server',
-   adapter: node({ mode: 'standalone' }),
+   adapter: nitro(),
  });
```

Then start the server from Nitro's output folder instead of `dist/`:

```diff
- node dist/server/entry.mjs
+ node .output/server/index.mjs
```

## Equivalents

| `@astrojs/node`                                                  | `astro-adapter-nitro`                                                                                         |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `mode: 'standalone'`                                             | `nitroConfig: { preset: 'node-server' }` (the default), or `'node-cluster'` for one process per CPU           |
| `mode: 'middleware'`, `handler(req, res, next, locals)`          | `nitroConfig: { preset: 'node-middleware' }`, `middleware(req, res)` exported from `.output/server/index.mjs` |
| `PORT`, `HOST`                                                   | `PORT` or `NITRO_PORT`, `HOST` or `NITRO_HOST`                                                                |
| `SERVER_CERT_PATH`, `SERVER_KEY_PATH`                            | `NITRO_SSL_CERT`, `NITRO_SSL_KEY` (a file path or the PEM text)                                               |
| `ASTRO_NODE_AUTOSTART`, `startServer()`                          | Not available. Use `node-middleware` to run the site inside your own server.                                  |
| Static files served from `dist/client`                           | Served from `.output/public`. With `node-middleware`, serve that folder yourself.                             |
| Sessions use the filesystem by default                           | The same on Node presets. Other presets need a `session.driver`.                                              |
| `bodySizeLimit`, `experimentalDisableStreaming`, `staticHeaders` | Same names, same defaults.                                                                                    |
| Node image endpoint                                              | Astro's generic image endpoint                                                                                |

## Behavior differences

- **Middleware mode answers every request.** A path that matches no page renders your `404.astro`, where `@astrojs/node` called `next()` so your server could handle it.
- **No `next` or `locals` in middleware mode.** The handler is `middleware(req, res)`. Pass data to Astro some other way, such as headers.
- **A path outside `base` gets the 404 page.** With `base` set, `@astrojs/node` also served the index page at `/`.
- **A malformed URL such as `/%E0%A4%A` gets a 400 with a JSON body** from Nitro, instead of plain-text `Bad request.`.
- **The default content type is written `text/plain; charset=utf-8`**, with a space.
- **Nitro rewrites don't reach Astro on Node.** Astro reads the raw Node request, as it does with `@astrojs/node`, for its `allowedDomains`, body limit and client address handling. A Nitro `routeRules` rewrite, or a Nitro middleware that changes the URL or reads the body, doesn't change what Astro sees.
- **Images on demand go through Astro's generic endpoint.** It fetches local images over HTTP from your own server, so the server must be able to reach itself.
