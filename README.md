# astro-adapter-nitro

Build your Astro site into a [Nitro](https://nitro.build) server.

Nitro is the server toolkit behind Nuxt, TanStack Start and others. Using it as Astro's adapter gives you:

- **One build, many hosts.** Nitro's presets target Node, Bun, Deno and many hosting platforms. You change one option instead of switching Astro adapters.
- **Nitro's own server routes next to your pages.** Put API handlers in `server/routes/` and they run alongside Astro, in `astro dev` too.
- **A site you can mount in another server.** The `node-middleware` preset gives you a plain `(req, res)` handler to plug into an existing Node app.

On Node it behaves like the official `@astrojs/node` adapter. If you're switching from that adapter, see [MIGRATING.md](./MIGRATING.md).

## Quick start

Install the adapter and Nitro:

```bash
pnpm add astro-adapter-nitro nitro
```

Add the adapter to your Astro config:

```js
// astro.config.mjs
import { defineConfig } from 'astro/config';
import nitro from 'astro-adapter-nitro';

export default defineConfig({
  output: 'server',
  adapter: nitro(),
});
```

Build and start the server:

```bash
pnpm astro build
node .output/server/index.mjs
```

The server listens on port 3000 unless you set `PORT`. Everything it needs is in `.output`:

```text
.output/
├── public/   static files: prerendered pages, images, CSS, JS
├── server/   the server, with its dependencies traced in
└── nitro.json
```

You can copy `.output` to another machine and run it there without `node_modules`.

## How it works

`astro build` runs as usual and writes your site to `dist/`. Then the adapter runs Nitro's build on that output:

- Prerendered pages and assets become Nitro's static files. Nitro serves them directly, and hashed files under `/_astro/` get a one-year immutable cache header.
- Everything else goes to Astro, which runs inside Nitro's server and renders pages on demand.

The Nitro build runs after every other integration has finished. Files that integrations such as `@astrojs/sitemap` or Pagefind write at the end of the build still end up in `.output/public`.

## Guides

### Deploy somewhere other than Node

Set `nitroConfig.preset` to any [Nitro preset](https://nitro.build/deploy):

```js
adapter: nitro({ nitroConfig: { preset: 'bun' } }),
```

You can also set the `NITRO_PRESET` environment variable at build time, which takes priority over `nitroConfig.preset`. Your hosting platform may set it for you.

Some things to know:

- `node-server` (the default) and `node-middleware` are tested end to end, and `bun` is tested to build. Other presets, `node-cluster` included, should work but are untested.
- Astro sessions use the filesystem on Node presets. On other presets, set a `session.driver` in your Astro config if you use sessions.

### Mount the site in your own Node server

Build with the `node-middleware` preset:

```js
adapter: nitro({ nitroConfig: { preset: 'node-middleware' } }),
```

`.output/server/index.mjs` then exports a `middleware(req, res)` handler instead of starting a server. This preset doesn't serve static files, so serve `.output/public` yourself, in front of the handler. For example, with Express:

```js
import express from 'express';
import { middleware } from './.output/server/index.mjs';

const app = express();
app.use(express.static('.output/public'));
app.use(middleware);
app.listen(3000);
```

The handler answers every request it gets. A path that matches no page gets your site's 404 page.

### Add Nitro server routes

Point Nitro at a server directory:

```js
adapter: nitro({ nitroConfig: { serverDir: './server' } }),
```

Then add routes with Nitro's file-based routing:

```ts
// server/routes/api/hello.ts
import { defineHandler } from 'nitro';

export default defineHandler(() => ({ hello: 'nitro' }));
```

`GET /api/hello` is handled by Nitro, both in the production build and during `astro dev`. In dev, a Nitro dev server runs next to Astro's and gets every request that matches a Nitro route.

Avoid a catch-all route such as `server/routes/[...].ts`. It takes every request, including Astro's pages and, in dev, Vite's own files.

### Ship packages Nitro can't trace

Nitro bundles your server code and copies the packages it can't bundle. A package that loads its files by a name computed at runtime, such as a platform-specific native binary, won't be found. List those packages with `traceDeps`:

```js
adapter: nitro({
  nitroConfig: { traceDeps: ['sharp*', '@libsql/*', 'libsql*'] },
}),
```

If the server fails at startup with `Cannot find module`, the missing package belongs in this list.

### Preview a build locally

```bash
pnpm astro build
pnpm astro preview
```

The preview serves the Nitro output the same way production does, including trailing-slash redirects and Astro's `server.headers`.

## Reference

### Options

| Option                          | Default              | Description                                                                                                                                                            |
| ------------------------------- | -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `bodySizeLimit`                 | `1073741824` (1 GiB) | Largest request body accepted on Node presets, in bytes. `0` or `Infinity` removes the limit.                                                                          |
| `experimentalDisableStreaming`  | `false`              | Send each page in one piece instead of streaming it.                                                                                                                   |
| `staticHeaders`                 | `false`              | Send the Content-Security-Policy headers of prerendered pages. Needs `security.csp` in your Astro config.                                                              |
| `nitroConfig`                   | `{}`                 | [Nitro config](https://nitro.build/config), merged over the adapter's. For example `preset`, `compatibilityDate`, `traceDeps`, `serverDir`, `routeRules` or `storage`. |
| `nitroConfig.preset`            | `'node-server'`      | The Nitro preset to build for. `NITRO_PRESET` takes priority.                                                                                                          |
| `nitroConfig.compatibilityDate` | `'latest'`           | Nitro's compatibility date.                                                                                                                                            |

### Environment variables

These are read by the built server at runtime, unless noted.

| Variable                          | Description                                                 |
| --------------------------------- | ----------------------------------------------------------- |
| `PORT` or `NITRO_PORT`            | Port to listen on. Default `3000`.                          |
| `HOST` or `NITRO_HOST`            | Address to listen on.                                       |
| `NITRO_SSL_CERT`, `NITRO_SSL_KEY` | Serve HTTPS. Each takes a file path or the PEM text.        |
| `NITRO_PRESET`                    | At build time: the preset, overriding `nitroConfig.preset`. |

## Contributing

```bash
pnpm install
pnpm build
pnpm test
```

`playground/` has two example sites that use the adapter from this repo: `blog` (a static blog with MDX, RSS and a sitemap) and `hackernews` (on-demand pages fetching an API). The tests in `test/integration/node-parity/` are ported from `@astrojs/node`'s own test suite.

### Releasing

Releases use [changelogen](https://github.com/unjs/changelogen) and [Conventional Commits](https://www.conventionalcommits.org) (`feat:`, `fix:`, `docs:`, ...). From a clean `main`:

```bash
pnpm release
```

This runs the format check, build, typecheck and unit tests (the Release workflow runs the full suite before publishing), then:

1. picks the next version from the commits since the last tag, updates `package.json` and `CHANGELOG.md`
2. commits, tags `vX.Y.Z` and pushes both

The tag starts the [Release workflow](.github/workflows/release.yml), which tests again, publishes to npm through [trusted publishing](https://docs.npmjs.com/trusted-publishers) with provenance, and creates the GitHub release from `CHANGELOG.md`. A version with a prerelease part (`0.2.0-beta.1`) is published under the `next` dist-tag. A version that's already on npm is skipped.

To choose the version yourself, pass it: `pnpm release -r 0.1.0`.

#### First release

npm only accepts a trusted publisher for a package that already exists, so publish the first version by hand:

```bash
npm login
pnpm pack --out package.tgz
npm publish ./package.tgz --access public
```

On npmjs.com, open the package's settings and add a trusted publisher: GitHub Actions, repository `manot40/astro-adapter-nitro`, workflow `release.yml`. Then run `pnpm release -r 0.1.0` to write the changelog and tag the release. The workflow skips the npm step for 0.1.0 and creates the GitHub release.

## License

MIT
