import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

export class UnsafeUrlError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UnsafeUrlError';
  }
}

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split('.').map((n) => Number.parseInt(n, 10));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  const [a, b] = parts as [number, number, number, number];
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a === 169 && b === 254) return true; // link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 192 && b === 0) return true;
  if (a === 198 && (b === 18 || b === 19)) return true; // benchmark / fake-ip
  if (a >= 224) return true; // multicast / reserved
  return false;
}

export function isPrivateIp(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase().replace(/^\[|\]$/g, '');
  const version = isIP(ip);
  if (version === 4) return isPrivateIpv4(ip);
  if (version === 6) {
    if (ip === '::' || ip === '::1') return true;
    if (ip.startsWith('fc') || ip.startsWith('fd')) return true; // ULA fc00::/7
    if (ip.startsWith('fe8') || ip.startsWith('fe9') || ip.startsWith('fea') || ip.startsWith('feb')) return true; // fe80::/10
    if (ip.startsWith('ff')) return true; // multicast
    const v4Mapped = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (v4Mapped?.[1]) return isPrivateIpv4(v4Mapped[1]);
    return false;
  }
  return true;
}

const BLOCKED_HOST_SUFFIXES = ['.localhost', '.local', '.internal', '.home.arpa'];

export interface ValidateUrlOptions {
  allowPrivateForTest?: boolean;
  lookupFn?: (hostname: string) => Promise<{ address: string }[]>;
}

/**
 * Validates that an external AI base URL or image URL uses HTTPS and resolves exclusively to public IPs.
 */
export async function validateExternalUrl(raw: string, opts: ValidateUrlOptions = {}): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new UnsafeUrlError('Invalid URL format');
  }

  if (url.username || url.password) {
    throw new UnsafeUrlError('URL credentials are not allowed');
  }

  if (!opts.allowPrivateForTest && url.protocol !== 'https:') {
    throw new UnsafeUrlError('Only HTTPS URLs are allowed');
  }
  if (opts.allowPrivateForTest && url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new UnsafeUrlError('Only HTTP/HTTPS URLs are allowed');
  }

  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) throw new UnsafeUrlError('Missing hostname');

  if (!opts.allowPrivateForTest) {
    if (host === 'localhost' || BLOCKED_HOST_SUFFIXES.some((s) => host.endsWith(s))) {
      throw new UnsafeUrlError('Local or internal hosts are not allowed');
    }

    if (isIP(host)) {
      if (isPrivateIp(host)) throw new UnsafeUrlError('Private IP addresses are not allowed');
      return url;
    }

    let records: { address: string }[];
    try {
      const resolver = opts.lookupFn ?? ((h: string) => lookup(h, { all: true }));
      records = await resolver(host);
    } catch {
      throw new UnsafeUrlError('Failed to resolve upstream hostname');
    }
    if (!records.length) throw new UnsafeUrlError('Upstream hostname resolved to no addresses');
    for (const rec of records) {
      if (isPrivateIp(rec.address)) {
        throw new UnsafeUrlError('Upstream hostname resolved to a private IP');
      }
    }
  }

  return url;
}
