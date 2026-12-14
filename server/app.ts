import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import {
  AiUpstreamError,
  generateMemeCaptions,
  generateMemeImage,
  planMemeFromPrompt,
  verifyTurnstileToken,
  type AiRequestDeps,
  type MemeLocale,
  type MemeStyle,
  type UpstreamEndpoint,
} from './ai.js';
import { isSiteCaptionEnabled, isSiteImageEnabled, type ImageProtocol, type ServerConfig } from './config.js';
import { rejectCrossSitePost } from './origin.js';
import { FixedWindowLimiter, msUntilNextUtcDay, Semaphore, SemaphoreFullError, utcDayKey } from './limits.js';
import { classifyByokHost } from './byok-hosts.js';
import { UnsafeUrlError } from './ssrf.js';
import { createStaticHandler, setCommonSecurityHeaders } from './static.js';

const MINUTE_MS = 60_000;
const MAX_CAPTION_BODY = 2 * 1024 * 1024;
const MAX_GENERATE_BODY = 32 * 1024;
const DATA_URL_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const VALID_STYLES = new Set<MemeStyle>(['auto', 'roast', 'work', 'absurd', 'classic']);

interface ByokPayload {
  baseUrl?: unknown;
  apiKey?: unknown;
  model?: unknown;
  imageBaseUrl?: unknown;
  imageApiKey?: unknown;
  imageModel?: unknown;
  imageProtocol?: unknown;
}

class RequestError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function sendJson(res: ServerResponse, status: number, body: unknown, extraHeaders?: Record<string, string>): void {
  const buf = Buffer.from(JSON.stringify(body), 'utf8');
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  if (extraHeaders) {
    for (const [k, v] of Object.entries(extraHeaders)) res.setHeader(k, v);
  }
  res.setHeader('Content-Length', String(buf.length));
  res.end(buf);
}

function resolveClientIp(req: IncomingMessage, trustedHeader: string): string {
  if (trustedHeader) {
    const raw = req.headers[trustedHeader];
    const headerVal = Array.isArray(raw) ? raw[0] : raw;
    const first = headerVal?.split(',')[0]?.trim();
    if (first) return first;
  }
  return req.socket.remoteAddress ?? 'unknown';
}

async function readJsonBody(req: IncomingMessage, maxBytes: number): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = typeof chunk === 'string' ? Buffer.from(chunk) : (chunk as Buffer);
    total += buf.length;
    if (total > maxBytes) {
      throw new RequestError(413, 'PAYLOAD_TOO_LARGE', 'Request body is too large');
    }
    chunks.push(buf);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.concat(chunks, total).toString('utf8'));
  } catch {
    throw new RequestError(400, 'INVALID_JSON', 'Request body must be valid JSON');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new RequestError(400, 'INVALID_JSON', 'Request body must be a JSON object');
  }
  return parsed as Record<string, unknown>;
}

function parseLocale(raw: unknown): MemeLocale {
  return raw === 'en' ? 'en' : 'zh';
}

function parseStyle(raw: unknown): MemeStyle {
  return typeof raw === 'string' && VALID_STYLES.has(raw as MemeStyle) ? (raw as MemeStyle) : 'auto';
}

function parseProtocol(raw: unknown): ImageProtocol | undefined {
  if (raw === 'auto' || raw === 'images' || raw === 'chat') return raw;
  return undefined;
}

/** Returns true when the host is a custom one that needs a Turnstile check; throws for hosts that are never allowed. */
function byokHostNeedsHumanCheck(baseUrl: string, extraHosts: readonly string[]): boolean {
  const kind = classifyByokHost(baseUrl, extraHosts);
  if (kind === 'invalid') {
    throw new RequestError(400, 'BYOK_HOST_NOT_ALLOWED', 'The API Base URL must be a public HTTPS address on port 443');
  }
  return kind === 'custom';
}

function resolveByokCaptionEndpoint(raw: unknown, extraHosts: readonly string[]): { endpoint: UpstreamEndpoint; customHost: boolean } | null {
  if (!raw || typeof raw !== 'object') return null;
  const b = raw as ByokPayload;
  const apiKey = typeof b.apiKey === 'string' ? b.apiKey.trim() : '';
  if (!apiKey) return null;
  const baseUrl = typeof b.baseUrl === 'string' && b.baseUrl.trim() ? b.baseUrl.trim() : 'https://api.openai.com/v1';
  const model = typeof b.model === 'string' && b.model.trim() ? b.model.trim() : 'gpt-4o-mini';
  const customHost = byokHostNeedsHumanCheck(baseUrl, extraHosts);
  return { endpoint: { baseUrl, apiKey, model }, customHost };
}

function resolveByokImageEndpoint(
  raw: unknown,
  extraHosts: readonly string[],
): { text: UpstreamEndpoint | null; image: UpstreamEndpoint | null; customHost: boolean } {
  if (!raw || typeof raw !== 'object') return { text: null, image: null, customHost: false };
  const b = raw as ByokPayload;
  const mainKey = typeof b.apiKey === 'string' ? b.apiKey.trim() : '';
  const imgKey = (typeof b.imageApiKey === 'string' ? b.imageApiKey.trim() : '') || mainKey;
  if (!imgKey) return { text: null, image: null, customHost: false };
  const mainBase = typeof b.baseUrl === 'string' && b.baseUrl.trim() ? b.baseUrl.trim() : 'https://api.openai.com/v1';
  const imgBase = (typeof b.imageBaseUrl === 'string' && b.imageBaseUrl.trim() ? b.imageBaseUrl.trim() : '') || mainBase;
  const imgCustom = byokHostNeedsHumanCheck(imgBase, extraHosts);
  const textCustom = mainKey ? byokHostNeedsHumanCheck(mainBase, extraHosts) : false;
  const imgModel = typeof b.imageModel === 'string' && b.imageModel.trim() ? b.imageModel.trim() : 'gpt-image-1';
  const textModel = typeof b.model === 'string' && b.model.trim() ? b.model.trim() : 'gpt-4o-mini';
  return {
    text: mainKey ? { baseUrl: mainBase, apiKey: mainKey, model: textModel } : null,
    image: { baseUrl: imgBase, apiKey: imgKey, model: imgModel, protocol: parseProtocol(b.imageProtocol) },
    customHost: imgCustom || textCustom,
  };
}

export interface CreateServerOptions {
  config: ServerConfig;
  aiDeps?: AiRequestDeps;
}

export function createMemeServer({ config, aiDeps = {} }: CreateServerOptions): Server {
  const turnstileEnabled = Boolean(config.turnstileSiteKey && config.turnstileSecretKey);
  const staticHandler = createStaticHandler(config.staticDir, turnstileEnabled ? config.turnstileSiteKey : undefined);
  const limiter = new FixedWindowLimiter();
  const semaphore = new Semaphore(config.maxConcurrency);

  const server = createServer(async (req, res) => {
    setCommonSecurityHeaders(res);

    let url: URL;
    try {
      url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
    } catch {
      sendJson(res, 400, { error: { code: 'BAD_URL', message: 'Invalid request URL' } });
      return;
    }

    const pathname = url.pathname;

    if (pathname === '/healthz') {
      res.statusCode = 200;
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.end('ok');
      return;
    }

    if (req.method === 'POST' && pathname.startsWith('/api/')) {
      const rejection = rejectCrossSitePost(req.headers, config.allowedOrigins);
      if (rejection) {
        sendJson(res, rejection.status, { error: { code: rejection.code, message: rejection.message } });
        return;
      }
    }

    if (pathname === '/api/ai/status' && req.method === 'GET') {
      sendJson(res, 200, {
        captionEnabled: isSiteCaptionEnabled(config),
        imageEnabled: isSiteImageEnabled(config),
        byokSupported: true,
        turnstileSiteKey: turnstileEnabled ? config.turnstileSiteKey : null,
        limits: {
          captionPerDay: config.captionDailyLimitPerIp,
          imagePerDay: config.imageDailyLimitPerIp,
        },
      });
      return;
    }

    if (pathname === '/api/ai/caption' && req.method === 'POST') {
      await handleCaption(req, res);
      return;
    }

    if (pathname === '/api/ai/generate' && req.method === 'POST') {
      await handleGenerate(req, res);
      return;
    }

    if (pathname.startsWith('/api/')) {
      sendJson(res, 404, { error: { code: 'NOT_FOUND', message: 'API route not found' } });
      return;
    }

    if (staticHandler.serve(req, res, pathname)) return;

    res.statusCode = 404;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.end('Not Found');
  });

  function checkAndConsumeQuotas(
    ip: string,
    kind: 'caption' | 'image',
    isByok: boolean,
  ): { undoKeys: string[]; remainingDaily: number | null } {
    const now = Date.now();
    const minLimit = isByok ? config.byokRateLimitPerMinute : config.rateLimitPerMinute;
    const minKey = `min:${isByok ? 'byok' : 'site'}:${ip}`;
    const minRes = limiter.consume(minKey, minLimit, MINUTE_MS, now);
    if (!minRes.allowed) {
      throw new RequestError(429, 'RATE_LIMITED', 'Too many requests, please wait a moment');
    }
    if (isByok) {
      return { undoKeys: [], remainingDaily: null };
    }

    const day = utcDayKey(now);
    const dayMs = msUntilNextUtcDay(now);
    const ipDayLimit = kind === 'caption' ? config.captionDailyLimitPerIp : config.imageDailyLimitPerIp;
    const globalLimit = kind === 'caption' ? config.globalCaptionDailyLimit : config.globalImageDailyLimit;

    const ipDayKey = `day:${kind}:${day}:${ip}`;
    const globalKey = `global:${kind}:${day}`;

    const ipRes = limiter.consume(ipDayKey, ipDayLimit, dayMs, now);
    if (!ipRes.allowed) {
      throw new RequestError(429, 'DAILY_QUOTA_EXCEEDED', 'Daily free AI quota reached. Add your own API key in AI Settings to continue.');
    }

    const globalRes = limiter.consume(globalKey, globalLimit, dayMs, now);
    if (!globalRes.allowed) {
      limiter.refund(ipDayKey, now);
      throw new RequestError(429, 'GLOBAL_QUOTA_EXCEEDED', 'Site daily free AI budget reached. Add your own API key in AI Settings to continue.');
    }

    return { undoKeys: [ipDayKey, globalKey], remainingDaily: ipRes.remaining };
  }

  async function verifySiteTurnstile(ip: string, token: unknown): Promise<void> {
    if (!turnstileEnabled) return;
    const ok = await verifyTurnstileToken(
      {
        secretKey: config.turnstileSecretKey,
        token: typeof token === 'string' ? token : '',
        remoteIp: ip,
      },
      aiDeps.fetchFn,
    );
    if (!ok) {
      throw new RequestError(403, 'TURNSTILE_FAILED', 'Human verification failed, please retry');
    }
  }

  /** A custom BYOK host is only called for a verified human; without Turnstile configured it is refused outright. */
  async function verifyCustomHostTurnstile(ip: string, token: unknown): Promise<void> {
    if (!turnstileEnabled) {
      throw new RequestError(400, 'BYOK_HOST_NOT_ALLOWED', 'Custom API hosts need human verification, which is not enabled on this server');
    }
    await verifySiteTurnstile(ip, token);
  }

  async function handleCaption(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const ip = resolveClientIp(req, config.trustedIpHeader);
    let undoKeys: string[] = [];
    try {
      const body = await readJsonBody(req, MAX_CAPTION_BODY);
      const imageDataUrl = typeof body.imageDataUrl === 'string' ? body.imageDataUrl.trim() : '';
      if (!DATA_URL_RE.test(imageDataUrl)) {
        throw new RequestError(400, 'INVALID_IMAGE', 'Expected a base64 JPEG, PNG, or WebP image');
      }

      const locale = parseLocale(body.locale);
      const style = parseStyle(body.style);
      const topic = typeof body.topic === 'string' ? body.topic.trim().slice(0, 200) : '';

      const byokResolved = resolveByokCaptionEndpoint(body.byok, config.byokExtraHosts);
      const byokEndpoint = byokResolved?.endpoint ?? null;
      const isByok = Boolean(byokEndpoint);
      if (!isByok && !isSiteCaptionEnabled(config)) {
        throw new RequestError(503, 'AI_NOT_CONFIGURED', 'Free AI caption service is not configured yet. Add your own API key in AI Settings.');
      }

      if (!isByok) await verifySiteTurnstile(ip, body.turnstileToken);
      else if (byokResolved?.customHost) await verifyCustomHostTurnstile(ip, body.turnstileToken);

      const quota = checkAndConsumeQuotas(ip, 'caption', isByok);
      undoKeys = quota.undoKeys;

      const endpoint: UpstreamEndpoint = byokEndpoint ?? {
        baseUrl: config.aiBaseUrl,
        apiKey: config.aiApiKey,
        model: config.aiVisionModel,
      };

      const suggestions = await semaphore.run(() =>
        generateMemeCaptions({ imageDataUrl, locale, style, topic }, endpoint, aiDeps),
      );
      undoKeys = [];
      sendJson(res, 200, {
        suggestions,
        mode: isByok ? 'byok' : 'site',
        remainingDaily: quota.remainingDaily,
      });
    } catch (err) {
      for (const k of undoKeys) limiter.refund(k);
      handleError(res, err);
    }
  }

  async function handleGenerate(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const ip = resolveClientIp(req, config.trustedIpHeader);
    let undoKeys: string[] = [];
    try {
      const body = await readJsonBody(req, MAX_GENERATE_BODY);
      const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
      if (!prompt || prompt.length > 500) {
        throw new RequestError(400, 'INVALID_PROMPT', 'Prompt must be between 1 and 500 characters');
      }

      const locale = parseLocale(body.locale);
      const style = parseStyle(body.style);

      const byok = resolveByokImageEndpoint(body.byok, config.byokExtraHosts);
      const isByok = Boolean(byok.image);
      if (!isByok && !isSiteImageEnabled(config)) {
        throw new RequestError(503, 'AI_IMAGE_NOT_CONFIGURED', 'Free AI image generation is not configured yet. Add your own API key in AI Settings.');
      }

      if (!isByok) await verifySiteTurnstile(ip, body.turnstileToken);
      else if (byok.customHost) await verifyCustomHostTurnstile(ip, body.turnstileToken);

      const quota = checkAndConsumeQuotas(ip, 'image', isByok);
      undoKeys = quota.undoKeys;

      const imageEndpoint: UpstreamEndpoint = byok.image ?? {
        baseUrl: config.aiImageBaseUrl,
        apiKey: config.aiImageApiKey,
        model: config.aiImageModel,
        protocol: config.aiImageProtocol,
      };

      const textEndpoint: UpstreamEndpoint | null = isByok
        ? byok.text
        : isSiteCaptionEnabled(config)
          ? { baseUrl: config.aiBaseUrl, apiKey: config.aiApiKey, model: config.aiVisionModel }
          : null;

      const result = await semaphore.run(async () => {
        const concept = textEndpoint
          ? await planMemeFromPrompt({ prompt, locale, style }, textEndpoint, aiDeps)
          : {
              imagePrompt: `${prompt}, expressive meme reaction scene, clean composition, no text, no letters, no watermark`,
              suggestions: [
                {
                  layout: 'top-caption' as const,
                  top: prompt.slice(0, 80),
                  bottom: '',
                  tag: locale === 'zh' ? '默认' : 'Meme',
                },
              ],
            };
        const imageDataUrl = await generateMemeImage(concept.imagePrompt, imageEndpoint, aiDeps);
        return { imageDataUrl, suggestions: concept.suggestions };
      });

      undoKeys = [];
      sendJson(res, 200, {
        imageDataUrl: result.imageDataUrl,
        suggestions: result.suggestions,
        mode: isByok ? 'byok' : 'site',
        remainingDaily: quota.remainingDaily,
      });
    } catch (err) {
      for (const k of undoKeys) limiter.refund(k);
      handleError(res, err);
    }
  }

  return server;
}

function handleError(res: ServerResponse, err: unknown): void {
  if (err instanceof RequestError) {
    sendJson(res, err.status, { error: { code: err.code, message: err.message } });
    return;
  }
  if (err instanceof SemaphoreFullError) {
    sendJson(res, 429, { error: { code: 'BUSY', message: 'AI queue is busy, please try again shortly' } });
    return;
  }
  if (err instanceof UnsafeUrlError) {
    sendJson(res, 400, { error: { code: 'UNSAFE_URL', message: err.message } });
    return;
  }
  if (err instanceof AiUpstreamError) {
    sendJson(res, err.status, { error: { code: err.code, message: err.message } });
    return;
  }
  sendJson(res, 500, { error: { code: 'INTERNAL_ERROR', message: 'Unexpected server error' } });
}
