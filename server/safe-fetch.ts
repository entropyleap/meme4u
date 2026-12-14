import { lookup as dnsLookup } from 'node:dns/promises';
import type { LookupFunction } from 'node:net';
import { request as httpsRequest } from 'node:https';
import { isIP } from 'node:net';
import { Readable } from 'node:stream';
import { isPrivateIp, UnsafeUrlError } from './ssrf.js';

export interface ResolvedAddress {
  address: string;
  family?: number;
}

export type ResolveFn = (hostname: string) => Promise<ResolvedAddress[]>;

const defaultResolve: ResolveFn = async (hostname) => dnsLookup(hostname, { all: true });

/**
 * A socket-level `lookup` that runs at connect time: the address that is validated is the address that is dialed,
 * so a hostname cannot resolve to a public IP during validation and to a private IP when connecting (DNS rebinding).
 */
export function createGuardedLookup(resolve: ResolveFn = defaultResolve): LookupFunction {
  return (hostname, options, callback) => {
    resolve(hostname).then(
      (records) => {
        if (records.length === 0) {
          callback(new UnsafeUrlError('Upstream hostname resolved to no addresses'), '', 4);
          return;
        }
        const blocked = records.find((record) => isPrivateIp(record.address));
        if (blocked) {
          callback(new UnsafeUrlError('Upstream hostname resolved to a private IP'), '', 4);
          return;
        }
        const withFamily = records.map((record) => ({ address: record.address, family: record.family ?? isIP(record.address) }));
        if (options.all) {
          callback(null, withFamily);
          return;
        }
        const first = withFamily[0] as { address: string; family: number };
        callback(null, first.address, first.family);
      },
      (error: unknown) => callback(error instanceof Error ? error : new Error('DNS lookup failed'), '', 4),
    );
  };
}

function abortError(): Error {
  const error = new Error('The operation was aborted');
  error.name = 'AbortError';
  return error;
}

function toHeaders(raw: Record<string, string | string[] | undefined>): Headers {
  const headers = new Headers();
  for (const [key, value] of Object.entries(raw)) {
    if (value === undefined) continue;
    for (const item of Array.isArray(value) ? value : [value]) headers.append(key, item);
  }
  return headers;
}

/**
 * The only way server code may call out to user-influenced URLs. HTTPS only, no redirects,
 * and every connection is checked against the private/reserved IP rules at connect time.
 */
export function createSafeFetch(resolve: ResolveFn = defaultResolve): typeof fetch {
  const lookup = createGuardedLookup(resolve);
  return (async (input: Parameters<typeof fetch>[0], init: RequestInit = {}) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (url.protocol !== 'https:') throw new UnsafeUrlError('Only HTTPS URLs are allowed');
    const hostname = url.hostname.replace(/^\[|\]$/g, '');
    if (isIP(hostname) && isPrivateIp(hostname)) throw new UnsafeUrlError('Private IP addresses are not allowed');

    const headers: Record<string, string> = {};
    new Headers(init.headers).forEach((value, key) => {
      headers[key] = value;
    });
    const body = typeof init.body === 'string' ? init.body : undefined;
    if (init.body !== undefined && body === undefined) throw new TypeError('safeFetch only supports string bodies');
    if (body !== undefined && headers['content-length'] === undefined) headers['content-length'] = String(Buffer.byteLength(body));

    return new Promise<Response>((resolveResponse, reject) => {
      if (init.signal?.aborted) {
        reject(abortError());
        return;
      }
      const req = httpsRequest(
        {
          protocol: 'https:',
          hostname,
          port: url.port || 443,
          path: `${url.pathname}${url.search}`,
          method: init.method ?? 'GET',
          headers,
          lookup,
        },
        (res) => {
          const status = res.statusCode ?? 0;
          if (status >= 300 && status < 400) {
            res.resume();
            reject(new Error('Redirects are not allowed'));
            return;
          }
          const nullBody = status === 204 || status === 205 || status === 304;
          if (nullBody) res.resume();
          resolveResponse(
            new Response(nullBody ? null : (Readable.toWeb(res) as unknown as ReadableStream<Uint8Array>), {
              status,
              statusText: res.statusMessage ?? '',
              headers: toHeaders(res.headers),
            }),
          );
        },
      );
      const onAbort = () => req.destroy(abortError());
      init.signal?.addEventListener('abort', onAbort, { once: true });
      req.on('close', () => init.signal?.removeEventListener('abort', onAbort));
      req.on('error', reject);
      req.end(body);
    });
  }) as typeof fetch;
}

export const safeFetch: typeof fetch = createSafeFetch();
