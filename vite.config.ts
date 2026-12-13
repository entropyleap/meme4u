/// <reference types="vitest/config" />
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, type Plugin } from 'vite';

const require = createRequire(import.meta.url);

const EMOJI_CATEGORY_ORDER = [
  'Smileys & Emotion',
  'People & Body',
  'Animals & Nature',
  'Food & Drink',
  'Travel & Places',
  'Activities',
  'Objects',
  'Symbols',
  'Flags',
] as const;

const SKIN_TONE_SUFFIX = /-(light|medium-light|medium|medium-dark|dark)$/;

interface IconifyIcons {
  icons: Record<string, { body: string; width?: number; height?: number }>;
  width?: number;
  height?: number;
}

interface IconifyMeta {
  categories?: Record<string, string[]>;
}

interface EmojiBundle {
  indexJson: string;
  svgs: Map<string, string>;
}

let cachedEmojiBundle: EmojiBundle | null = null;

function buildEmojiBundle(): EmojiBundle {
  if (cachedEmojiBundle) return cachedEmojiBundle;
  const iconsPath = require.resolve('@iconify-json/fluent-emoji-flat/icons.json');
  const metaPath = require.resolve('@iconify-json/fluent-emoji-flat/metadata.json');
  const data = JSON.parse(readFileSync(iconsPath, 'utf8')) as IconifyIcons;
  const meta = JSON.parse(readFileSync(metaPath, 'utf8')) as IconifyMeta;
  const defaultW = data.width ?? 32;
  const defaultH = data.height ?? 32;
  const svgs = new Map<string, string>();
  const items: { id: string; c: number }[] = [];
  const seen = new Set<string>();

  EMOJI_CATEGORY_ORDER.forEach((cat, catIndex) => {
    const names = meta.categories?.[cat] ?? [];
    for (const id of names) {
      if (seen.has(id)) continue;
      const icon = data.icons[id];
      if (!icon) continue;
      const base = id.replace(SKIN_TONE_SUFFIX, '');
      if (base !== id && data.icons[base]) continue;
      seen.add(id);
      const w = icon.width ?? defaultW;
      const h = icon.height ?? defaultH;
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 ${w} ${h}">${icon.body}</svg>`;
      svgs.set(id, svg);
      items.push({ id, c: catIndex });
    }
  });

  const indexJson = JSON.stringify({ categories: EMOJI_CATEGORY_ORDER, items });
  cachedEmojiBundle = { indexJson, svgs };
  return cachedEmojiBundle;
}

/**
 * Serves Fluent Emoji Flat SVGs and search index from the same origin in dev/preview,
 * and emits them as plain static files into dist/emoji/ on production build.
 */
function fluentEmojiAssets(): Plugin {
  const serveMiddleware = (req: { url?: string }, res: { setHeader: (k: string, v: string) => void; end: (b: string) => void }, next: () => void) => {
    const urlPath = (req.url ?? '').split('?')[0] ?? '';
    if (urlPath === '/emoji/index.json' || urlPath.endsWith('/emoji/index.json')) {
      const bundle = buildEmojiBundle();
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.end(bundle.indexJson);
      return;
    }
    const match = urlPath.match(/\/emoji\/svg\/([a-z0-9-]+)\.svg$/);
    if (match?.[1]) {
      const svg = buildEmojiBundle().svgs.get(match[1]);
      if (svg) {
        res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        res.end(svg);
        return;
      }
    }
    next();
  };

  return {
    name: 'meme4u-fluent-emoji',
    configureServer(server) {
      server.middlewares.use(serveMiddleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(serveMiddleware);
    },
    generateBundle() {
      const bundle = buildEmojiBundle();
      this.emitFile({ type: 'asset', fileName: 'emoji/index.json', source: bundle.indexJson });
      for (const [id, svg] of bundle.svgs) {
        this.emitFile({ type: 'asset', fileName: `emoji/svg/${id}.svg`, source: svg });
      }
    },
  };
}

function contentSecurityPolicy(): Plugin {
  return {
    name: 'meme4u-csp',
    apply: 'build',
    transformIndexHtml(html) {
      const hashes = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(
        ([, body]) => `'sha256-${createHash('sha256').update(body ?? '').digest('base64')}'`,
      );
      const policy = [
        "default-src 'self'",
        `script-src 'self' ${hashes.join(' ')}`,
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' blob: data:",
        "font-src 'self' data:",
        "connect-src 'self' blob: data:",
        "worker-src 'self' blob:",
        "object-src 'none'",
        "base-uri 'none'",
        "form-action 'none'",
      ].join('; ');
      return html.replace('<head>', `<head>\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`);
    },
  };
}

/** Every target browser reads WOFF2, so drop the legacy WOFF fallbacks Fontsource lists. */
function woff2Only(): Plugin {
  return {
    name: 'meme4u-woff2-only',
    enforce: 'pre',
    transform(code, id) {
      if (!/@fontsource\/.+\.css$/.test(id)) return null;
      return { code: code.replace(/,\s*url\([^)]+\.woff\)\s*format\('woff'\)/g, ''), map: null };
    },
  };
}

export default defineConfig(({ command }) => ({
  base: process.env.VITE_BASE_PATH ?? (command === 'build' ? './' : '/'),
  plugins: [woff2Only(), fluentEmojiAssets(), svelte(), tailwindcss(), contentSecurityPolicy()],
  build: {
    assetsInlineLimit: (file: string) => (/\.woff2?$/.test(file) ? false : undefined),
  },
  server: {
    host: '127.0.0.1',
    headers: {
      'referrer-policy': 'no-referrer',
      'x-content-type-options': 'nosniff',
      'x-frame-options': 'DENY',
    },
    proxy: {
      '/api': process.env.MEME4U_API_URL ?? 'http://127.0.0.1:8789',
    },
  },
  test: {
    include: ['src/**/*.test.ts', 'server/**/*.test.ts'],
  },
}));
