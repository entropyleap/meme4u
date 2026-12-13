import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

export function setCommonSecurityHeaders(res: ServerResponse): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
}

function escapeAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function prepareIndexHtml(rawHtml: string, turnstileSiteKey?: string): string {
  if (!turnstileSiteKey) return rawHtml;
  const cf = 'https://challenges.cloudflare.com';
  let html = rawHtml.replace(
    /(<meta\s+http-equiv="Content-Security-Policy"\s+content=")([^"]+)("\s*\/?>)/i,
    (_m, prefix: string, csp: string, suffix: string) => {
      const updated = csp
        .replace(/script-src ([^;]+)/, `script-src $1 ${cf}`)
        .replace(/connect-src ([^;]+)/, `connect-src $1 ${cf}`)
        .replace(/worker-src ([^;]+)/, `worker-src $1 ${cf}`);
      const withFrame = updated.includes('frame-src') ? updated : `${updated}; frame-src ${cf}`;
      return `${prefix}${withFrame}${suffix}`;
    },
  );
  const metaTag = `<meta name="meme4u-turnstile-site-key" content="${escapeAttr(turnstileSiteKey)}" />`;
  if (!html.includes('name="meme4u-turnstile-site-key"') && html.includes('</head>')) {
    html = html.replace('</head>', `    ${metaTag}\n  </head>`);
  }
  return html;
}

function cacheHeadersForPath(urlPath: string): { cacheControl: string; cdnCacheControl?: string } {
  if (urlPath.startsWith('/assets/') || urlPath.startsWith('/emoji/svg/')) {
    return { cacheControl: 'public, max-age=31536000, immutable' };
  }
  if (urlPath === '/emoji/index.json') {
    return { cacheControl: 'public, max-age=3600' };
  }
  if (urlPath === '/icon.svg' || urlPath === '/og-image.png') {
    return { cacheControl: 'public, max-age=86400' };
  }
  if (urlPath === '/' || urlPath === '/index.html') {
    return {
      cacheControl: 'public, max-age=60, stale-while-revalidate=3600',
      cdnCacheControl: 'public, max-age=600, stale-while-revalidate=3600',
    };
  }
  return { cacheControl: 'public, max-age=300' };
}

export interface StaticHandler {
  serve(req: IncomingMessage, res: ServerResponse, pathname: string): boolean;
}

export function createStaticHandler(staticDir: string, turnstileSiteKey?: string): StaticHandler {
  const rootDir = path.resolve(staticDir);
  const indexPath = path.join(rootDir, 'index.html');
  const indexBuf = existsSync(indexPath)
    ? Buffer.from(prepareIndexHtml(readFileSync(indexPath, 'utf8'), turnstileSiteKey), 'utf8')
    : null;
  const indexStat = existsSync(indexPath) ? statSync(indexPath) : null;
  const indexEtag = indexStat ? `"${indexStat.mtimeMs.toString(36)}-${indexBuf?.length.toString(36) ?? '0'}"` : null;

  return {
    serve(req: IncomingMessage, res: ServerResponse, pathname: string): boolean {
      if (req.method !== 'GET' && req.method !== 'HEAD') return false;

      let decoded: string;
      try {
        decoded = decodeURIComponent(pathname);
      } catch {
        res.statusCode = 400;
        res.end('Bad Request');
        return true;
      }

      if (decoded === '/' || decoded === '/index.html') {
        if (!indexBuf) return false;
        const { cacheControl, cdnCacheControl } = cacheHeadersForPath('/');
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('Cache-Control', cacheControl);
        if (cdnCacheControl) res.setHeader('CDN-Cache-Control', cdnCacheControl);
        if (indexEtag) res.setHeader('ETag', indexEtag);
        if (indexStat) res.setHeader('Last-Modified', indexStat.mtime.toUTCString());
        if (indexEtag && req.headers['if-none-match'] === indexEtag) {
          res.statusCode = 304;
          res.end();
          return true;
        }
        res.setHeader('Content-Length', String(indexBuf.length));
        res.statusCode = 200;
        res.end(req.method === 'HEAD' ? undefined : indexBuf);
        return true;
      }

      if (decoded.includes('\0')) {
        res.statusCode = 400;
        res.end('Bad Request');
        return true;
      }

      const rel = decoded.replace(/^\/+/, '');
      const fullPath = path.resolve(rootDir, rel);
      if (fullPath !== rootDir && !fullPath.startsWith(rootDir + path.sep)) {
        res.statusCode = 403;
        res.end('Forbidden');
        return true;
      }

      let st;
      try {
        st = statSync(fullPath);
      } catch {
        return false;
      }
      if (!st.isFile()) return false;

      const ext = path.extname(fullPath).toLowerCase();
      const contentType = MIME_TYPES[ext] ?? 'application/octet-stream';
      const { cacheControl, cdnCacheControl } = cacheHeadersForPath(decoded);
      const etag = `"${st.mtimeMs.toString(36)}-${st.size.toString(36)}"`;

      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', cacheControl);
      if (cdnCacheControl) res.setHeader('CDN-Cache-Control', cdnCacheControl);
      res.setHeader('ETag', etag);
      res.setHeader('Last-Modified', st.mtime.toUTCString());

      if (req.headers['if-none-match'] === etag) {
        res.statusCode = 304;
        res.end();
        return true;
      }

      res.setHeader('Content-Length', String(st.size));
      res.statusCode = 200;
      if (req.method === 'HEAD') {
        res.end();
        return true;
      }
      const stream = createReadStream(fullPath);
      stream.on('error', () => {
        if (!res.headersSent) res.statusCode = 500;
        res.end();
      });
      stream.pipe(res);
      return true;
    },
  };
}
