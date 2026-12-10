# Changelog


## v0.1.1

[compare changes](https://github.com/manot40/astro-adapter-nitro/compare/v0.1.0...v0.1.1)

### 🚀 Enhancements

- ⚠️  Move preset and compatibilityDate into nitroConfig ([7ddd99e](https://github.com/manot40/astro-adapter-nitro/commit/7ddd99e))

### 🏡 Chore

- Exclude CHANGELOG.md from formatting ([237874a](https://github.com/manot40/astro-adapter-nitro/commit/237874a))

#### ⚠️ Breaking Changes

- ⚠️  Move preset and compatibilityDate into nitroConfig ([7ddd99e](https://github.com/manot40/astro-adapter-nitro/commit/7ddd99e))

## v0.1.0


### 🚀 Enhancements

- Scaffold astro-adapter-nitro and resolve options ([8f65c6b](https://github.com/manot40/astro-adapter-nitro/commit/8f65c6b))
- Build the Nitro config from Astro output ([737b434](https://github.com/manot40/astro-adapter-nitro/commit/737b434))
- Stage error pages and file-format pages for Nitro ([235710c](https://github.com/manot40/astro-adapter-nitro/commit/235710c))
- Apply trailingSlash to prerendered pages in front of Nitro static ([5ec5011](https://github.com/manot40/astro-adapter-nitro/commit/5ec5011))
- Fetch-style server entry with Node adapter request parity ([e364191](https://github.com/manot40/astro-adapter-nitro/commit/e364191))
- Build Astro into Nitro output with node-server parity ([ec73ead](https://github.com/manot40/astro-adapter-nitro/commit/ec73ead))
- Preview and node-middleware support ([b5254f0](https://github.com/manot40/astro-adapter-nitro/commit/b5254f0))
- Run Nitro routes during astro dev ([828c72f](https://github.com/manot40/astro-adapter-nitro/commit/828c72f))
- Add playground integrations ([720846a](https://github.com/manot40/astro-adapter-nitro/commit/720846a))

### 🩹 Fixes

- Do not serve dotfiles outside .well-known; port static file tests ([d759961](https://github.com/manot40/astro-adapter-nitro/commit/d759961))
- Apply static CSP headers under base and to .html paths; port header tests ([2527028](https://github.com/manot40/astro-adapter-nitro/commit/2527028))
- Keep Nitro's default dev log level ([5121d4b](https://github.com/manot40/astro-adapter-nitro/commit/5121d4b))
- Review findings (listener leak, preview redirects and headers, build.assets, node-middleware plugin, staging, dev cleanup) ([b29aad0](https://github.com/manot40/astro-adapter-nitro/commit/b29aad0))
- Build Nitro after every integration's astro:build:done (sitemap, Pagefind, minifiers) ([4c11dc2](https://github.com/manot40/astro-adapter-nitro/commit/4c11dc2))

### 📖 Documentation

- README with options and @astrojs/node differences; record as-built changes ([dbf850b](https://github.com/manot40/astro-adapter-nitro/commit/dbf850b))
- Rewrite README for people adopting Nitro; move @astrojs/node notes to MIGRATING.md ([5b92153](https://github.com/manot40/astro-adapter-nitro/commit/5b92153))

### 🏡 Chore

- Run formatter ([7c069b5](https://github.com/manot40/astro-adapter-nitro/commit/7c069b5))
- Add repository metadata ([bea886a](https://github.com/manot40/astro-adapter-nitro/commit/bea886a))
- Start at 0.0.0 so the first release bumps to 0.1.0 ([ffea563](https://github.com/manot40/astro-adapter-nitro/commit/ffea563))
- Leave GitHub releases to the Release workflow ([620920e](https://github.com/manot40/astro-adapter-nitro/commit/620920e))

### ✅ Tests

- Port @astrojs/node API route, URL, header and stream error tests ([1620a0b](https://github.com/manot40/astro-adapter-nitro/commit/1620a0b))
- Port @astrojs/node prerender and error page tests ([219d08b](https://github.com/manot40/astro-adapter-nitro/commit/219d08b))
- Port @astrojs/node trailing slash tests ([58ae00c](https://github.com/manot40/astro-adapter-nitro/commit/58ae00c))
- Port @astrojs/node URL tests ([5746554](https://github.com/manot40/astro-adapter-nitro/commit/5746554))
- Port @astrojs/node image endpoint tests ([f0e49fb](https://github.com/manot40/astro-adapter-nitro/commit/f0e49fb))
- Port @astrojs/node session, relocation and rejection tests ([81f65c5](https://github.com/manot40/astro-adapter-nitro/commit/81f65c5))
- Port @astrojs/node aborted request and asset tests ([32742d9](https://github.com/manot40/astro-adapter-nitro/commit/32742d9))
- Run astro dev in the foreground; release runs unit tests only ([d7420e7](https://github.com/manot40/astro-adapter-nitro/commit/d7420e7))

### 🤖 CI

- Add CI and tag-triggered release workflows with changelogen ([09313f1](https://github.com/manot40/astro-adapter-nitro/commit/09313f1))
- Build before typecheck ([4e83807](https://github.com/manot40/astro-adapter-nitro/commit/4e83807))
- Publish through npm trusted publishing only ([2089c4a](https://github.com/manot40/astro-adapter-nitro/commit/2089c4a))

