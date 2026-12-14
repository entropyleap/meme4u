import type { ImageProtocol } from './config.js';
import { createSafeFetch, safeFetch, type ResolveFn } from './safe-fetch.js';
import { UnsafeUrlError, validateExternalUrl, type ValidateUrlOptions } from './ssrf.js';

export type MemeStyle = 'auto' | 'roast' | 'work' | 'absurd' | 'classic';
export type MemeLocale = 'zh' | 'en';
export type MemeLayout = 'top-bottom' | 'top-caption';

export interface MemeCaptionSuggestion {
  layout: MemeLayout;
  top: string;
  bottom: string;
  tag: string;
}

export interface UpstreamEndpoint {
  baseUrl: string;
  apiKey: string;
  model: string;
  protocol?: ImageProtocol;
}

export interface AiRequestDeps {
  fetchFn?: typeof fetch;
  urlOptions?: ValidateUrlOptions;
  /** Overrides DNS resolution done at connect time by the default outbound fetch (tests only). */
  connectResolver?: ResolveFn;
}

export class AiUpstreamError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'AiUpstreamError';
    this.status = status;
    this.code = code;
  }
}

const STYLE_INSTRUCTIONS: Record<MemeStyle, { zh: string; en: string }> = {
  auto: {
    zh: '自然有趣、网感好、一针见血，涵盖不同角度（如反转、共鸣、吐槽）',
    en: 'sharp, punchy, internet-native humor covering varied angles (relatable, ironic, twist)',
  },
  roast: {
    zh: '犀利吐槽、阴阳怪气、反差感强，但不要低俗辱骂',
    en: 'witty deadpan roast, ironic contrast, punchy without hate speech',
  },
  work: {
    zh: '打工人/职场/摸鱼/周一/需求变更/开会共鸣梗',
    en: 'relatable workplace, Monday blues, meetings, deadlines, Slack/email humor',
  },
  absurd: {
    zh: '脑洞抽象、无厘头、互联网发疯文学、意想不到的神转折',
    en: 'surreal, absurd, unhinged internet humor with unexpected twists',
  },
  classic: {
    zh: '经典双行上下冲击力梗图风格（简短有力，每行不超过 12 字）',
    en: 'classic Impact-style two-line meme format (short, punchy, setup top / punchline bottom)',
  },
};

function outboundFetch(deps: AiRequestDeps): typeof fetch {
  if (deps.fetchFn) return deps.fetchFn;
  return deps.connectResolver ? createSafeFetch(deps.connectResolver) : safeFetch;
}

function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.trim().replace(/\/+$/, '');
}

function joinApiPath(baseUrl: string, suffix: string): string {
  const clean = normalizeBaseUrl(baseUrl);
  if (clean.endsWith(suffix)) return clean;
  return `${clean}${suffix}`;
}

async function readJsonWithCap(res: Response, maxBytes: number): Promise<unknown> {
  const buf = await readBufferWithCap(res, maxBytes);
  const text = buf.toString('utf8');
  try {
    return JSON.parse(text);
  } catch {
    throw new AiUpstreamError(502, 'UPSTREAM_INVALID_JSON', 'AI service returned non-JSON response');
  }
}

async function readBufferWithCap(res: Response, maxBytes: number): Promise<Buffer> {
  const reader = res.body?.getReader();
  if (!reader) {
    const ab = await res.arrayBuffer();
    if (ab.byteLength > maxBytes) {
      throw new AiUpstreamError(502, 'UPSTREAM_TOO_LARGE', 'Upstream response exceeded size limit');
    }
    return Buffer.from(ab);
  }
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new AiUpstreamError(502, 'UPSTREAM_TOO_LARGE', 'Upstream response exceeded size limit');
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks, total);
}

function extractUpstreamErrorMessage(payload: unknown, fallback: string): string {
  if (payload && typeof payload === 'object') {
    const err = (payload as { error?: { message?: unknown } | string }).error;
    if (typeof err === 'string' && err.trim()) return err.trim().slice(0, 200);
    if (err && typeof err === 'object' && typeof err.message === 'string' && err.message.trim()) {
      return err.message.trim().slice(0, 200);
    }
  }
  return fallback;
}

function extractChatText(payload: unknown): string {
  if (!payload || typeof payload !== 'object') return '';
  const choices = (payload as { choices?: unknown[] }).choices;
  if (!Array.isArray(choices) || !choices.length) return '';
  const msg = (choices[0] as { message?: { content?: unknown } })?.message;
  if (!msg) return '';
  if (typeof msg.content === 'string') return msg.content;
  if (Array.isArray(msg.content)) {
    return msg.content
      .map((part) => {
        if (typeof part === 'string') return part;
        if (part && typeof part === 'object' && typeof (part as { text?: unknown }).text === 'string') {
          return (part as { text: string }).text;
        }
        return '';
      })
      .join('\n');
  }
  return '';
}

function extractJsonObject(raw: string): unknown {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced?.[1]?.trim() ?? trimmed;
  try {
    return JSON.parse(candidate);
  } catch {
    const first = candidate.indexOf('{');
    const last = candidate.lastIndexOf('}');
    if (first >= 0 && last > first) {
      return JSON.parse(candidate.slice(first, last + 1));
    }
    throw new Error('Could not parse JSON from model output');
  }
}

export function parseCaptionSuggestions(rawText: string): MemeCaptionSuggestion[] {
  const parsed = extractJsonObject(rawText) as { suggestions?: unknown };
  const list = Array.isArray(parsed?.suggestions) ? parsed.suggestions : Array.isArray(parsed) ? parsed : [];
  const out: MemeCaptionSuggestion[] = [];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const top = typeof rec.top === 'string' ? rec.top.trim().slice(0, 120) : '';
    const bottom = typeof rec.bottom === 'string' ? rec.bottom.trim().slice(0, 120) : '';
    if (!top && !bottom) continue;
    const rawLayout = typeof rec.layout === 'string' ? rec.layout.trim().toLowerCase() : '';
    const layout: MemeLayout =
      rawLayout === 'top-caption' || (!bottom && rawLayout !== 'top-bottom') ? 'top-caption' : 'top-bottom';
    const tag = typeof rec.tag === 'string' ? rec.tag.trim().slice(0, 24) : '';
    out.push({
      layout,
      top: top || bottom,
      bottom: layout === 'top-caption' ? '' : bottom,
      tag,
    });
    if (out.length >= 4) break;
  }
  return out;
}

async function callChatCompletions(
  endpoint: UpstreamEndpoint,
  body: Record<string, unknown>,
  timeoutMs: number,
  deps: AiRequestDeps,
): Promise<unknown> {
  const url = joinApiPath(endpoint.baseUrl, '/chat/completions');
  await validateExternalUrl(url, deps.urlOptions);
  const fetchFn = outboundFetch(deps);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchFn(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${endpoint.apiKey}`,
      },
      body: JSON.stringify(body),
      redirect: 'error',
      signal: controller.signal,
    });
    const payload = await readJsonWithCap(res, 12 * 1024 * 1024).catch((err) => {
      if (!res.ok) return null;
      throw err;
    });
    if (!res.ok) {
      const msg = extractUpstreamErrorMessage(payload, `Upstream returned HTTP ${res.status}`);
      const mapped = res.status === 401 || res.status === 403 ? 401 : res.status === 429 ? 429 : 502;
      throw new AiUpstreamError(mapped, 'UPSTREAM_ERROR', msg);
    }
    return payload;
  } catch (err) {
    if (err instanceof AiUpstreamError || err instanceof UnsafeUrlError) throw err;
    if (err instanceof Error && err.name === 'AbortError') {
      throw new AiUpstreamError(504, 'UPSTREAM_TIMEOUT', 'AI model timed out, please retry');
    }
    throw new AiUpstreamError(502, 'UPSTREAM_NETWORK', err instanceof Error ? err.message : 'Network error');
  } finally {
    clearTimeout(timer);
  }
}

function isDeepSeekOfficial(baseUrl: string): boolean {
  try {
    const host = new URL(baseUrl).hostname.toLowerCase();
    return host === 'api.deepseek.com' || host.endsWith('.deepseek.com');
  } catch {
    return false;
  }
}

export async function generateMemeCaptions(
  input: {
    imageDataUrl: string;
    locale: MemeLocale;
    style: MemeStyle;
    topic?: string;
  },
  endpoint: UpstreamEndpoint,
  deps: AiRequestDeps = {},
): Promise<MemeCaptionSuggestion[]> {
  const langRule =
    input.locale === 'zh'
      ? '输出简体中文梗图文案，口语自然有网感；每条尽量简短有力（top-bottom 每行建议 4-14 字，top-caption 建议 8-28 字）。'
      : 'Write punchy English meme captions; keep lines short and readable (top-bottom: 3-9 words per line; top-caption: 6-18 words).';
  const styleRule = STYLE_INSTRUCTIONS[input.style][input.locale];
  const topicText = input.topic?.trim().slice(0, 200) ?? '';
  const topicLine = topicText ? `\nUser context/topic hint: ${topicText}` : '';

  const textOnly = isDeepSeekOfficial(endpoint.baseUrl);
  if (textOnly && !topicText) {
    throw new AiUpstreamError(
      400,
      'VISION_NOT_SUPPORTED',
      'DeepSeek official API is text-only. Describe the image in the topic box, or switch to a vision model.',
    );
  }

  const systemPrompt = [
    'You are a top-tier internet meme writer.',
    textOnly
      ? 'Based on the user’s description of their image, craft 4 distinct, hilarious meme caption options.'
      : 'Inspect the user image carefully (expressions, objects, contrast, vibe) and craft 4 distinct, hilarious meme caption options.',
    langRule,
    `Style direction: ${styleRule}`,
    'Mix layouts naturally: include both "top-bottom" (classic setup top + punchline bottom) and "top-caption" (single witty caption above the image with empty bottom).',
    'Return ONLY valid JSON with this exact schema (no markdown commentary):',
    '{"suggestions":[{"layout":"top-bottom","top":"...","bottom":"...","tag":"2-4 char label"}]}',
  ].join('\n');

  const userContent = textOnly
    ? `Write 4 meme caption ideas for an image described as: ${topicText}`
    : [
        {
          type: 'text',
          text: `Write 4 meme caption ideas for this image.${topicLine}`,
        },
        {
          type: 'image_url',
          image_url: { url: input.imageDataUrl },
        },
      ];

  const payload = await callChatCompletions(
    endpoint,
    {
      model: endpoint.model,
      temperature: 0.9,
      max_tokens: 600,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userContent },
      ],
    },
    35_000,
    deps,
  );

  const text = extractChatText(payload);
  let suggestions: MemeCaptionSuggestion[];
  try {
    suggestions = parseCaptionSuggestions(text);
  } catch {
    throw new AiUpstreamError(502, 'CAPTION_PARSE_FAILED', 'AI returned an unreadable caption format');
  }
  if (!suggestions.length) {
    throw new AiUpstreamError(502, 'CAPTION_EMPTY', 'AI did not return any caption suggestions');
  }
  return suggestions;
}

export interface PlannedMemeConcept {
  imagePrompt: string;
  suggestions: MemeCaptionSuggestion[];
}

export async function planMemeFromPrompt(
  input: {
    prompt: string;
    locale: MemeLocale;
    style: MemeStyle;
  },
  endpoint: UpstreamEndpoint,
  deps: AiRequestDeps = {},
): Promise<PlannedMemeConcept> {
  const langRule =
    input.locale === 'zh'
      ? 'captions 用简体中文，短小精悍有网感。'
      : 'Write captions in sharp, natural English.';
  const styleRule = STYLE_INSTRUCTIONS[input.style][input.locale];

  const systemPrompt = [
    'You are a creative director for viral internet memes.',
    'Given a user idea, design:',
    '1) "imagePrompt": an expressive, vivid English prompt for an image generator depicting the visual scene ONLY. CRITICAL: explicitly specify NO text, NO words, NO letters, NO captions, NO watermarks inside the image. Strong facial expression, clear focal subject, clean composition suitable as a meme template.',
    '2) "suggestions": 4 funny meme captions to overlay on top of that generated image.',
    langRule,
    `Style direction: ${styleRule}`,
    'Return ONLY valid JSON matching:',
    '{"imagePrompt":"...","suggestions":[{"layout":"top-bottom","top":"...","bottom":"...","tag":"..."}]}',
  ].join('\n');

  const payload = await callChatCompletions(
    endpoint,
    {
      model: endpoint.model,
      temperature: 0.9,
      max_tokens: 750,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: `Meme idea: ${input.prompt.trim().slice(0, 500)}` },
      ],
    },
    30_000,
    deps,
  );

  const text = extractChatText(payload);
  try {
    const parsed = extractJsonObject(text) as { imagePrompt?: unknown };
    const imagePrompt =
      typeof parsed?.imagePrompt === 'string' && parsed.imagePrompt.trim()
        ? parsed.imagePrompt.trim().slice(0, 1000)
        : `${input.prompt.trim()}, expressive meme reaction scene, clean composition, no text, no letters, no watermark`;
    const suggestions = parseCaptionSuggestions(text);
    return {
      imagePrompt,
      suggestions: suggestions.length
        ? suggestions
        : [
            {
              layout: 'top-caption',
              top: input.prompt.trim().slice(0, 80),
              bottom: '',
              tag: input.locale === 'zh' ? '默认' : 'Meme',
            },
          ],
    };
  } catch {
    return {
      imagePrompt: `${input.prompt.trim()}, expressive meme reaction scene, vivid lighting, clean composition, no text, no letters, no watermark`,
      suggestions: [
        {
          layout: 'top-caption',
          top: input.prompt.trim().slice(0, 80),
          bottom: '',
          tag: input.locale === 'zh' ? '默认' : 'Meme',
        },
      ],
    };
  }
}

export function resolveImageProtocol(endpoint: UpstreamEndpoint): 'images' | 'chat' {
  if (endpoint.protocol === 'images' || endpoint.protocol === 'chat') return endpoint.protocol;
  const base = endpoint.baseUrl.toLowerCase();
  const model = endpoint.model.toLowerCase();
  if (base.includes('openrouter.ai') || model.includes('gemini') || model.includes('gpt-5-image')) {
    return 'chat';
  }
  return 'images';
}

function extractDataUrlFromChatImagePayload(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object') return null;
  const choices = (payload as { choices?: unknown[] }).choices;
  if (!Array.isArray(choices) || !choices.length) return null;
  const msg = (choices[0] as { message?: Record<string, unknown> })?.message;
  if (!msg) return null;

  // OpenRouter format: message.images = [{ type: 'image_url', image_url: { url: 'data:image/...' } }]
  if (Array.isArray(msg.images)) {
    for (const item of msg.images) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as { image_url?: { url?: unknown }; url?: unknown; b64_json?: unknown };
      if (typeof rec.image_url?.url === 'string' && rec.image_url.url.trim()) return rec.image_url.url.trim();
      if (typeof rec.url === 'string' && rec.url.trim()) return rec.url.trim();
      if (typeof rec.b64_json === 'string' && rec.b64_json.trim()) {
        return `data:image/png;base64,${rec.b64_json.trim()}`;
      }
    }
  }

  // Array content parts with image_url
  if (Array.isArray(msg.content)) {
    for (const part of msg.content) {
      if (!part || typeof part !== 'object') continue;
      const rec = part as { type?: unknown; image_url?: { url?: unknown } };
      if (rec.type === 'image_url' && typeof rec.image_url?.url === 'string' && rec.image_url.url.trim()) {
        return rec.image_url.url.trim();
      }
    }
  }

  // Fallback: inline data URL in string content
  if (typeof msg.content === 'string') {
    const match = msg.content.match(/data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+/);
    if (match?.[0]) return match[0];
  }
  return null;
}

function isSiliconFlow(baseUrl: string): boolean {
  try {
    const host = new URL(baseUrl).hostname.toLowerCase();
    return host === 'api.siliconflow.cn' || host === 'api.siliconflow.com' || host.endsWith('.siliconflow.cn') || host.endsWith('.siliconflow.com');
  } catch {
    return false;
  }
}

function sniffRasterMime(buf: Buffer): string | null {
  if (buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png';
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (
    buf.length >= 12 &&
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return 'image/webp';
  }
  return null;
}

async function normalizeImageToDataUrl(rawUrlOrData: string, deps: AiRequestDeps): Promise<string> {
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(rawUrlOrData)) {
    return rawUrlOrData;
  }
  await validateExternalUrl(rawUrlOrData, deps.urlOptions);
  const fetchFn = outboundFetch(deps);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  try {
    const res = await fetchFn(rawUrlOrData, { redirect: 'error', signal: controller.signal });
    if (!res.ok) {
      throw new AiUpstreamError(502, 'IMAGE_DOWNLOAD_FAILED', `Failed to fetch generated image (HTTP ${res.status})`);
    }
    const buf = await readBufferWithCap(res, 12 * 1024 * 1024);
    const headerType = (res.headers.get('content-type') ?? '').split(';')[0]?.trim().toLowerCase() ?? '';
    const mime = /^image\/(png|jpeg|jpg|webp)$/.test(headerType)
      ? headerType === 'image/jpg'
        ? 'image/jpeg'
        : headerType
      : sniffRasterMime(buf);
    if (!mime) {
      throw new AiUpstreamError(502, 'IMAGE_INVALID_TYPE', 'Generated asset was not a supported raster image');
    }
    return `data:${mime};base64,${buf.toString('base64')}`;
  } finally {
    clearTimeout(timer);
  }
}

export async function generateMemeImage(
  imagePrompt: string,
  endpoint: UpstreamEndpoint,
  deps: AiRequestDeps = {},
): Promise<string> {
  if (isDeepSeekOfficial(endpoint.baseUrl)) {
    throw new AiUpstreamError(
      400,
      'IMAGE_PROVIDER_UNSUPPORTED',
      'DeepSeek official API does not support image generation. Configure a separate Image Base URL (e.g. SiliconFlow / OpenRouter / OpenAI) in AI Settings.',
    );
  }

  const protocol = resolveImageProtocol(endpoint);

  if (protocol === 'chat') {
    const payload = await callChatCompletions(
      endpoint,
      {
        model: endpoint.model,
        modalities: ['image', 'text'],
        messages: [
          {
            role: 'user',
            content: `Generate a square meme template illustration/photo: ${imagePrompt}. Do NOT render any text or letters in the image.`,
          },
        ],
      },
      65_000,
      deps,
    );
    const extracted = extractDataUrlFromChatImagePayload(payload);
    if (!extracted) {
      throw new AiUpstreamError(502, 'IMAGE_MISSING', 'AI model did not return an image');
    }
    return normalizeImageToDataUrl(extracted, deps);
  }

  // Standard OpenAI-compatible & SiliconFlow POST /images/generations
  const url = joinApiPath(endpoint.baseUrl, '/images/generations');
  await validateExternalUrl(url, deps.urlOptions);
  const fetchFn = outboundFetch(deps);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 65_000);
  try {
    const siliconFlow = isSiliconFlow(endpoint.baseUrl);
    const body: Record<string, unknown> = siliconFlow
      ? {
          model: endpoint.model,
          prompt: imagePrompt,
          image_size: '1024x1024',
          batch_size: 1,
        }
      : {
          model: endpoint.model,
          prompt: imagePrompt,
          n: 1,
          size: '1024x1024',
          ...(!/^gpt-image-/i.test(endpoint.model) ? { response_format: 'b64_json' } : {}),
        };

    const res = await fetchFn(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${endpoint.apiKey}`,
      },
      body: JSON.stringify(body),
      redirect: 'error',
      signal: controller.signal,
    });
    const payload = await readJsonWithCap(res, 16 * 1024 * 1024).catch((err) => {
      if (!res.ok) return null;
      throw err;
    });
    if (!res.ok) {
      const msg = extractUpstreamErrorMessage(payload, `Image generation failed (HTTP ${res.status})`);
      const mapped = res.status === 401 || res.status === 403 ? 401 : res.status === 429 ? 429 : 502;
      throw new AiUpstreamError(mapped, 'IMAGE_UPSTREAM_ERROR', msg);
    }

    const parsed = payload as {
      data?: Array<{ b64_json?: unknown; url?: unknown }>;
      images?: Array<{ b64_json?: unknown; url?: unknown }>;
    };
    const items = Array.isArray(parsed?.data)
      ? parsed.data
      : Array.isArray(parsed?.images)
        ? parsed.images
        : [];
    const first = items[0];
    if (typeof first?.b64_json === 'string' && first.b64_json.trim()) {
      return `data:image/png;base64,${first.b64_json.trim()}`;
    }
    if (typeof first?.url === 'string' && first.url.trim()) {
      return normalizeImageToDataUrl(first.url.trim(), deps);
    }
    throw new AiUpstreamError(502, 'IMAGE_MISSING', 'Image API returned neither b64_json nor url');
  } catch (err) {
    if (err instanceof AiUpstreamError || err instanceof UnsafeUrlError) throw err;
    if (err instanceof Error && err.name === 'AbortError') {
      throw new AiUpstreamError(504, 'UPSTREAM_TIMEOUT', 'Image generation timed out, please retry');
    }
    throw new AiUpstreamError(502, 'UPSTREAM_NETWORK', err instanceof Error ? err.message : 'Network error');
  } finally {
    clearTimeout(timer);
  }
}

export async function verifyTurnstileToken(
  input: { secretKey: string; token: string; remoteIp: string },
  fetchFn: typeof fetch = fetch,
): Promise<boolean> {
  if (!input.token.trim()) return false;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const form = new URLSearchParams();
    form.set('secret', input.secretKey);
    form.set('response', input.token.trim());
    if (input.remoteIp && input.remoteIp !== 'unknown') form.set('remoteip', input.remoteIp);
    const res = await fetchFn('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
      signal: controller.signal,
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { success?: boolean };
    return data.success === true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}
