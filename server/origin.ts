export interface CrossSiteRejection {
  status: 403 | 415;
  code: 'CROSS_SITE_REQUEST' | 'UNSUPPORTED_MEDIA_TYPE';
  message: string;
}

interface RequestHeaders {
  origin?: string | string[];
  host?: string | string[];
  'content-type'?: string | string[];
}

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? '';
}

export function parseAllowedOrigins(raw: string | undefined): string[] {
  const origins: string[] = [];
  for (const item of (raw ?? '').split(',')) {
    const trimmed = item.trim();
    if (!trimmed) continue;
    try {
      origins.push(new URL(trimmed).origin);
    } catch {
      continue;
    }
  }
  return origins;
}

/**
 * Guards state-changing POSTs against cross-site requests from browsers.
 * - A request without Origin (curl, server-to-server) passes the origin check.
 * - A request with Origin must come from the same host the client addressed (Host header) or from ALLOWED_ORIGINS.
 * - The body must be declared application/json, which a cross-site HTML form cannot send.
 */
export function rejectCrossSitePost(headers: RequestHeaders, allowedOrigins: readonly string[]): CrossSiteRejection | null {
  const origin = first(headers.origin);
  if (origin) {
    let originHost = '';
    try {
      originHost = new URL(origin).host.toLowerCase();
    } catch {
      originHost = '';
    }
    const host = first(headers.host).toLowerCase();
    const sameHost = originHost !== '' && originHost === host;
    if (!sameHost && !allowedOrigins.includes(origin)) {
      return { status: 403, code: 'CROSS_SITE_REQUEST', message: 'Cross-site requests are not allowed' };
    }
  }

  const mime = first(headers['content-type']).split(';', 1)[0]?.trim().toLowerCase() ?? '';
  if (mime !== 'application/json') {
    return { status: 415, code: 'UNSUPPORTED_MEDIA_TYPE', message: 'Content-Type must be application/json' };
  }
  return null;
}
