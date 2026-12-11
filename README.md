# meme4u

**English** | [简体中文](./README.zh-CN.md)

> Make a meme. Leave no trace.

meme4u is a meme maker that runs entirely in your browser. Drop in an image or GIF, add text, emoji and your own stickers, then export. There is no server-side processing, no upload and no account: your images never leave your device.

> Status: early development. Static image editing is being built; emoji, personal stickers and GIF editing come next.

## Features

- **Classic meme text**: one-click top and bottom captions in white with a black outline, auto-sized to fit
- **Caption bars**: add a white bar above or below the image for modern caption-style memes
- **Free layout**: move, scale, rotate and snap text and image layers; undo and redo
- **Mixed Chinese and English**: line wrapping that handles both, with bundled fonts so exports look the same everywhere
- **Export**: PNG or JPG at the original resolution, or copy straight to the clipboard
- **Bilingual interface**: English and Chinese, following your browser language
- **Light and dark themes**
- **Private by design**: a static site with no backend; images are processed locally and never uploaded

Planned: an emoji tray (Fluent Emoji Flat), personal stickers saved in your browser, and adding text to animated GIFs.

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

The production build lands in `dist/` as plain static files with relative paths, so it can be served from a domain root or a sub-path.

## Fonts and licenses

- [Anton](https://fonts.google.com/specimen/Anton), [Noto Sans SC](https://fonts.google.com/noto/specimen/Noto+Sans+SC) and [ZCOOL KuaiLe](https://fonts.google.com/specimen/ZCOOL+KuaiLe) are bundled through [Fontsource](https://fontsource.org/) under the SIL Open Font License 1.1.

## License

[MIT](./LICENSE)
