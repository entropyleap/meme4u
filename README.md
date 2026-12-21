# meme4u

**English** | [简体中文](./README.zh-CN.md)

> Make a meme. Leave no trace.

meme4u is a meme and GIF maker. Drop in an image or animated GIF, add text, emoji and your own stickers, then export. Everyday editing and export run entirely in your browser, with no upload and no account: your images never leave your device. Optional AI features are the only exception and go through meme4u's own small Node server (see [AI backend](#ai-backend-byok-hosts-and-turnstile)).

## Features

- **Classic meme text**: one-click top and bottom captions in white with a black outline, auto-sized to fit
- **Caption bars**: add a white or custom-colored bar above or below the image or GIF
- **Free layout**: move, scale, rotate and center-snap text, emoji and image layers; undo and redo
- **Emoji & personal stickers**: full self-hosted Fluent Emoji Flat tray (categories + bilingual search) and local personal stickers saved in IndexedDB
- **Animated GIF editing**: decode and play GIFs in a Web Worker, overlay text and stickers across every frame, and export with adjustable size, frame rate and color count
- **Mixed Chinese and English**: line wrapping that handles both, with bundled fonts so exports look the same everywhere
- **Export**: PNG or JPG at full resolution, copy PNG straight to the clipboard, or encode a new GIF locally
- **Bilingual interface & themes**: English and Chinese, light and dark themes following your system preferences
- **Private by design**: editing and export stay in your browser with no upload; only optional AI requests go through a small same-origin Node server proxy (custom BYOK hosts are gated by Turnstile). Zero third-party CDNs, and a strict build-time CSP

## Tech stack

- Svelte 5 + Runes
- Vite
- Tailwind CSS v4
- TypeScript (strict)
- Canvas 2D

## Run locally

Requirements:

- Node.js 24+
- pnpm 12+ (preferably through Corepack)

```bash
git clone https://github.com/entropyleap/meme4u.git
cd meme4u
corepack enable
pnpm install
pnpm dev
```

Then open http://127.0.0.1:5175.

## Checks and build

```bash
pnpm typecheck
pnpm test
pnpm build
```

The production build lands in `dist/` as plain static files with relative paths, so it can be served from a domain root or a sub-path (such as `/meme4u/`).

## AI backend: BYOK hosts and Turnstile

- Preset providers (DeepSeek, OpenRouter, SiliconFlow, OpenAI, DashScope) work without any human check.
- A custom API Base URL typed in AI Settings is allowed only after a Cloudflare Turnstile check on each request. It must still be HTTPS on port 443 without credentials, and the server blocks private/reserved addresses at connect time.
- Set both `TURNSTILE_SITE_KEY` (public, read at runtime and injected into the page, no build-time variable) and `TURNSTILE_SECRET_KEY` on the server. Without them, custom hosts are refused and the settings page says so.
- `BYOK_EXTRA_HOSTS` (optional, comma separated hostnames) lets operators trust extra hosts without Turnstile.

## Deploy

Merging to `main` deploys automatically: once the CI workflow on `main` succeeds, `.github/workflows/deploy.yml` builds the Docker image in GitHub Actions, pushes it to GHCR as `ghcr.io/entropyleap/meme4u:sha-<shortsha>`, syncs only `docker-compose.prod.yml` to `/opt/meme4u/` on the VPS, pulls that pinned image, restarts the container, and checks `http://127.0.0.1:8789/healthz` with retries. The `latest` tag is updated only after the health check passes.

- A manual run (`workflow_dispatch`) is only allowed on `main` and only when the latest CI run for that commit succeeded.
- Required repository secrets: `VPS_HOST`, `VPS_USER` (a non-root deploy user, `deploy`), `VPS_DEPLOY_KEY` (that user's private key), `VPS_KNOWN_HOSTS` (pinned host keys). The deploy fails if any is missing, if `VPS_USER` is `root`, or if the host key does not match.
- GHCR authentication uses the workflow's short-lived `GITHUB_TOKEN`; on the VPS it is passed only to a temporary `DOCKER_CONFIG` directory for the pull and removed afterwards. No long-lived registry token is stored on the server.
- Server prep: `/opt/meme4u` (including `.env.production`) owned by `deploy`, `deploy` in the `docker` group, and the deploy public key in `deploy`'s `authorized_keys`. The workflow never uses `sudo`.
- `.env.production` stays only on the server. The workflow no longer syncs the source tree or builds the production image on the VPS.
- Rollback to a previously pulled image: `cd /opt/meme4u && MEME4U_IMAGE=ghcr.io/entropyleap/meme4u:sha-<previous> docker compose -f docker-compose.prod.yml up -d`, then repeat the health check.

## Self-hosting headers (example)

`index.html` embeds a build-time Content-Security-Policy meta tag. At your web server / reverse proxy, add edge security headers and split cache lifetimes:

```caddyfile
header {
    X-Content-Type-Options "nosniff"
    X-Frame-Options "DENY"
    Referrer-Policy "no-referrer"
    Permissions-Policy "camera=(), microphone=(), geolocation=(), payment=()"
    Strict-Transport-Security "max-age=31536000; includeSubDomains"
}
@immutable path /assets/* /emoji/svg/*
header @immutable Cache-Control "public, max-age=31536000, immutable"
@html path / /index.html
header @html Cache-Control "no-cache"
```

## Assets and licenses

- [Anton](https://fonts.google.com/specimen/Anton), [Noto Sans SC](https://fonts.google.com/noto/specimen/Noto+Sans+SC) and [ZCOOL KuaiLe](https://fonts.google.com/specimen/ZCOOL+KuaiLe) are bundled through [Fontsource](https://fontsource.org/) under the SIL Open Font License 1.1.
- [Microsoft Fluent Emoji (Flat)](https://github.com/microsoft/fluentui-emoji) SVGs are self-hosted under the MIT License (`Copyright (c) Microsoft Corporation`).
- GIF decoding/encoding uses `gifuct-js` and `gifenc` (MIT); local sticker storage uses `idb-keyval` (Apache-2.0).

## License

[MIT](./LICENSE)
