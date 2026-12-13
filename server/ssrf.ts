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

function parseIpv6Groups(ip: string): number[] | null {
  let text = ip;
  const dotted = text.match(/^(.*:)(\d+\.\d+\.\d+\.\d+)$/);
  if (dotted?.[1] && dotted[2]) {
    const octets = dotted[2].split('.').map((n) => Number.parseInt(n, 10));
    if (octets.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return null;
    const [a, b, c, d] = octets as [number, number, number, number];
    text = `${dotted[1]}${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
  }
  const halves = text.split('::');
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(':') : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  const missing = 8 - head.length - tail.length;
  if (halves.length === 1 ? missing !== 0 : missing < 1) return null;
  const groups = [...head, ...Array<string>(halves.length === 2 ? missing : 0).fill('0'), ...tail].map((g) =>
    Number.parseInt(g, 16),
  );
  return groups.length === 8 && groups.every((g) => Number.isInteger(g) && g >= 0 && g <= 0xffff) ? groups : null;
}

/** IPv4 address embedded in an IPv6 literal (IPv4-mapped, IPv4-compatible, or NAT64 64:ff9b::/96), if any. */
function embeddedIpv4(groups: number[]): string | null {
  const [g0, g1, g2, g3, g4, g5, g6, g7] = groups as [number, number, number, number, number, number, number, number];
  const v4 = `${g6 >> 8}.${g6 & 0xff}.${g7 >> 8}.${g7 & 0xff}`;
  const upperZero = g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0;
  if (upperZero && g4 === 0 && g5 === 0xffff) return v4;
  if (upperZero && g4 === 0 && g5 === 0 && (g6 !== 0 || g7 > 1)) return v4;
  if (g0 === 0x64 && g1 === 0xff9b && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0) return v4;
  return null;
}

export function isPrivateIp(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase().replace(/^\[|\]$/g, '');
  const version = isIP(ip);
  if (version === 4) return isPrivateIpv4(ip);
  if (version === 6) {
    const groups = parseIpv6Groups(ip);
    if (!groups) return true;
    if (groups.slice(0, 7).every((g) => g === 0) && (groups[7] === 0 || groups[7] === 1)) return true; // :: and ::1
    const v4 = embeddedIpv4(groups);
    if (v4) return isPrivateIpv4(v4);
    const first = groups[0] as number;
    if ((first & 0xfe00) === 0xfc00) return true; // ULA fc00::/7
    if ((first & 0xffc0) === 0xfe80) return true; // link-local fe80::/10
    if ((first & 0xff00) === 0xff00) return true; // multicast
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
