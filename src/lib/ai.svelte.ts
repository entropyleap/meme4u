import { humanCheckRequirement, type HumanCheckRequirement } from './human-check';
import type { MemeDoc } from './model/types';

export type MemeStyle = 'auto' | 'roast' | 'work' | 'absurd' | 'classic';
export type MemeLayout = 'top-bottom' | 'top-caption';
export type ImageProtocol = 'auto' | 'images' | 'chat';

export interface MemeCaptionSuggestion {
  layout: MemeLayout;
  top: string;
  bottom: string;
  tag: string;
}

export interface AiStatus {
  captionEnabled: boolean;
  imageEnabled: boolean;
  byokSupported: boolean;
  turnstileSiteKey: string | null;
  limits: {
    captionPerDay: number;
    imagePerDay: number;
  };
}

export interface ByokConfig {
  enabled: boolean;
  baseUrl: string;
  apiKey: string;
  model: string;
  imageBaseUrl: string;
  imageApiKey: string;
  imageModel: string;
  imageProtocol: ImageProtocol;
}

export interface ProviderPreset {
  id: string;
  label: string;
  baseUrl: string;
  model: string;
  imageModel: string;
  imageProtocol: ImageProtocol;
  textOnly?: boolean;
}

export const AI_PRESETS: readonly ProviderPreset[] = [
  {
    id: 'deepseek',
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat',
    imageModel: '',
    imageProtocol: 'auto',
    textOnly: true,
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    model: 'google/gemini-2.5-flash',
    imageModel: 'google/gemini-2.5-flash-image',
    imageProtocol: 'chat',
  },
  {
    id: 'siliconflow',
    label: 'SiliconFlow',
    baseUrl: 'https://api.siliconflow.cn/v1',
    model: 'Qwen/Qwen2.5-VL-72B-Instruct',
    imageModel: 'black-forest-labs/FLUX.1-schnell',
    imageProtocol: 'images',
  },
  {
    id: 'openai',
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
    imageModel: 'gpt-image-1',
    imageProtocol: 'images',
  },
  {
    id: 'dashscope',
    label: 'DashScope',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    model: 'qwen-vl-plus',
    imageModel: 'wanx2.1-t2i-turbo',
    imageProtocol: 'images',
  },
];

const HUMAN_CHECK_TIMEOUT_MS = 45_000;
const BYOK_STORAGE_KEY = 'meme4u-ai-byok';

const DEFAULT_BYOK: ByokConfig = {
  enabled: false,
  baseUrl: 'https://api.openai.com/v1',
  apiKey: '',
  model: 'gpt-4o-mini',
  imageBaseUrl: '',
  imageApiKey: '',
  imageModel: 'gpt-image-1',
  imageProtocol: 'auto',
};

function loadByok(): ByokConfig {
  try {
    if (typeof localStorage === 'undefined') return { ...DEFAULT_BYOK };
    const raw = localStorage.getItem(BYOK_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_BYOK };
    const parsed = JSON.parse(raw) as Partial<ByokConfig>;
    return {
      enabled: Boolean(parsed.enabled),
      baseUrl: typeof parsed.baseUrl === 'string' && parsed.baseUrl.trim() ? parsed.baseUrl : DEFAULT_BYOK.baseUrl,
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : '',
      model: typeof parsed.model === 'string' && parsed.model.trim() ? parsed.model : DEFAULT_BYOK.model,
      imageBaseUrl: typeof parsed.imageBaseUrl === 'string' ? parsed.imageBaseUrl : '',
      imageApiKey: typeof parsed.imageApiKey === 'string' ? parsed.imageApiKey : '',
      imageModel: typeof parsed.imageModel === 'string' && parsed.imageModel.trim() ? parsed.imageModel : DEFAULT_BYOK.imageModel,
      imageProtocol:
        parsed.imageProtocol === 'images' || parsed.imageProtocol === 'chat' || parsed.imageProtocol === 'auto'
          ? parsed.imageProtocol
          : 'auto',
    };
  } catch {
    return { ...DEFAULT_BYOK };
  }
}

export class AiClientError extends Error {
  readonly code: string;
  readonly status: number;
  readonly suggestSettings: boolean;

  constructor(code: string, status: number, message: string) {
    super(message);
    this.name = 'AiClientError';
    this.code = code;
    this.status = status;
    this.suggestSettings =
      code === 'AI_NOT_CONFIGURED' ||
      code === 'AI_IMAGE_NOT_CONFIGURED' ||
      code === 'IMAGE_PROVIDER_UNSUPPORTED' ||
      code === 'VISION_NOT_SUPPORTED' ||
      code === 'DAILY_QUOTA_EXCEEDED' ||
      code === 'GLOBAL_QUOTA_EXCEEDED' ||
      status === 401;
  }
}

export function captureBasePreviewDataUrl(
  doc: MemeDoc,
  resolveImage: (assetId: string) => ImageBitmap | undefined,
  maxSide = 768,
): string {
  const { width: srcW, height: srcH } = doc.background;
  const scale = Math.min(1, maxSide / Math.max(srcW, srcH));
  const w = Math.max(1, Math.round(srcW * scale));
  const h = Math.max(1, Math.round(srcH * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');

  if (doc.background.kind === 'image') {
    const bmp = resolveImage(doc.background.assetId);
    if (bmp) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(bmp, 0, 0, w, h);
    } else {
      ctx.fillStyle = '#2b2d31';
      ctx.fillRect(0, 0, w, h);
    }
  } else {
    ctx.fillStyle = doc.background.color;
    ctx.fillRect(0, 0, w, h);
  }
  return canvas.toDataURL('image/jpeg', 0.82);
}

export function dataUrlToFile(dataUrl: string, filename = 'ai-meme.png'): File {
  const match = dataUrl.match(/^data:(image\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/i);
  if (!match?.[1] || !match[2]) throw new Error('Invalid image data URL');
  const mime = match[1].toLowerCase();
  const binary = atob(match[2]);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  const ext = mime === 'image/jpeg' ? 'jpg' : mime === 'image/webp' ? 'webp' : 'png';
  const finalName = filename.replace(/\.[^.]+$/, '') + `.${ext}`;
  return new File([bytes], finalName, { type: mime });
}

class AiStore {
  status = $state<AiStatus | null>(null);
  statusLoaded = $state(false);
  byok = $state<ByokConfig>(loadByok());
  suggestions = $state<MemeCaptionSuggestion[]>([]);
  activeSuggestionIndex = $state<number | null>(null);
  busyCaption = $state(false);
  busyGenerate = $state(false);
  remainingDailyCaption = $state<number | null>(null);
  remainingDailyImage = $state<number | null>(null);

  #statusPromise: Promise<AiStatus | null> | null = null;

  /** Single-use Cloudflare Turnstile token, set by the HumanCheck widget. */
  humanToken = $state<string | null>(null);
  /** Bumped whenever a token was consumed so the widget renders a fresh challenge. */
  humanResetCount = $state(0);
  #humanWaiters: Array<(ok: boolean) => void> = [];

  humanCheck: HumanCheckRequirement = $derived(
    humanCheckRequirement({
      byokEnabled: this.byok.enabled,
      baseUrl: this.byok.baseUrl,
      apiKey: this.byok.apiKey,
      imageBaseUrl: this.byok.imageBaseUrl,
      imageApiKey: this.byok.imageApiKey,
      siteKey: this.status?.turnstileSiteKey ?? null,
    }),
  );

  /** A custom API host is configured but this server cannot verify humans, so it would refuse the request. */
  customHostBlocked = $derived(this.byok.enabled && this.humanCheck === 'unavailable');

  hasCustomKey = $derived(this.byok.enabled && Boolean(this.byok.apiKey.trim() || this.byok.imageApiKey.trim()));
  canCaption = $derived(
    !this.customHostBlocked && ((this.byok.enabled && Boolean(this.byok.apiKey.trim())) || Boolean(this.status?.captionEnabled)),
  );
  canGenerate = $derived(
    !this.customHostBlocked &&
      ((this.byok.enabled && Boolean(this.byok.imageApiKey.trim() || this.byok.apiKey.trim())) || Boolean(this.status?.imageEnabled)),
  );

  saveByok(next: ByokConfig): void {
    this.byok = { ...next };
    try {
      localStorage.setItem(BYOK_STORAGE_KEY, JSON.stringify(this.byok));
    } catch {
      // Private browsing mode
    }
  }

  clearByok(): void {
    this.byok = { ...DEFAULT_BYOK };
    try {
      localStorage.removeItem(BYOK_STORAGE_KEY);
    } catch {
      // ignore
    }
  }

  clearSuggestions(): void {
    this.suggestions = [];
    this.activeSuggestionIndex = null;
  }

  #byokPayload(): Record<string, string> | undefined {
    if (!this.byok.enabled) return undefined;
    const apiKey = this.byok.apiKey.trim();
    const imageApiKey = this.byok.imageApiKey.trim();
    if (!apiKey && !imageApiKey) return undefined;
    return {
      baseUrl: this.byok.baseUrl.trim(),
      apiKey,
      model: this.byok.model.trim(),
      imageBaseUrl: this.byok.imageBaseUrl.trim(),
      imageApiKey,
      imageModel: this.byok.imageModel.trim(),
      imageProtocol: this.byok.imageProtocol,
    };
  }

  setHumanToken(token: string | null): void {
    this.humanToken = token;
    if (token) this.#settleHumanWaiters(true);
  }

  failHumanCheck(): void {
    this.humanToken = null;
    this.#settleHumanWaiters(false);
  }

  #settleHumanWaiters(ok: boolean): void {
    const waiters = this.#humanWaiters;
    this.#humanWaiters = [];
    for (const settle of waiters) settle(ok);
  }

  /** Returns a Turnstile token when the request needs one (waiting for the widget), or undefined when it does not. */
  async #takeHumanToken(): Promise<string | undefined> {
    await this.ensureStatus();
    const need = this.humanCheck;
    if (need === 'none') return undefined;
    if (need === 'unavailable') {
      throw new AiClientError('HUMAN_CHECK_UNAVAILABLE', 400, 'Custom API hosts need human verification');
    }
    if (!this.humanToken) {
      const ok = await new Promise<boolean>((resolve) => {
        const timer = setTimeout(() => settle(false), HUMAN_CHECK_TIMEOUT_MS);
        const settle = (value: boolean) => {
          clearTimeout(timer);
          this.#humanWaiters = this.#humanWaiters.filter((w) => w !== settle);
          resolve(value);
        };
        this.#humanWaiters.push(settle);
      });
      if (!ok || !this.humanToken) throw new AiClientError('HUMAN_CHECK_FAILED', 403, 'Human verification failed');
    }
    const token = this.humanToken;
    this.humanToken = null;
    this.humanResetCount += 1;
    return token ?? undefined;
  }

  async ensureStatus(): Promise<AiStatus | null> {
    if (this.statusLoaded) return this.status;
    if (!this.#statusPromise) {
      this.#statusPromise = fetch('./api/ai/status')
        .then(async (res) => {
          if (!res.ok) return null;
          const data = (await res.json()) as AiStatus;
          this.status = data;
          return data;
        })
        .catch(() => null)
        .finally(() => {
          this.statusLoaded = true;
        });
    }
    return this.#statusPromise;
  }

  async requestCaptions(input: {
    imageDataUrl: string;
    locale: 'zh' | 'en';
    style: MemeStyle;
    topic?: string;
  }): Promise<MemeCaptionSuggestion[]> {
    this.busyCaption = true;
    try {
      const turnstileToken = await this.#takeHumanToken();
      const res = await fetch('./api/ai/caption', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          imageDataUrl: input.imageDataUrl,
          locale: input.locale,
          style: input.style,
          topic: input.topic ?? '',
          byok: this.#byokPayload(),
          turnstileToken,
        }),
      });
      const data = (await res.json().catch(() => null)) as
        | { suggestions?: MemeCaptionSuggestion[]; remainingDaily?: number | null; error?: { code?: string; message?: string } }
        | null;
      if (!res.ok) {
        throw new AiClientError(
          data?.error?.code ?? 'REQUEST_FAILED',
          res.status,
          data?.error?.message ?? `HTTP ${res.status}`,
        );
      }
      const list = Array.isArray(data?.suggestions) ? data.suggestions : [];
      this.suggestions = list;
      this.activeSuggestionIndex = null;
      if (typeof data?.remainingDaily === 'number') {
        this.remainingDailyCaption = data.remainingDaily;
      }
      return list;
    } finally {
      this.busyCaption = false;
    }
  }

  async requestGenerate(input: {
    prompt: string;
    locale: 'zh' | 'en';
    style: MemeStyle;
  }): Promise<{ file: File; suggestions: MemeCaptionSuggestion[] }> {
    this.busyGenerate = true;
    try {
      const turnstileToken = await this.#takeHumanToken();
      const res = await fetch('./api/ai/generate', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          prompt: input.prompt,
          locale: input.locale,
          style: input.style,
          byok: this.#byokPayload(),
          turnstileToken,
        }),
      });
      const data = (await res.json().catch(() => null)) as
        | {
            imageDataUrl?: string;
            suggestions?: MemeCaptionSuggestion[];
            remainingDaily?: number | null;
            error?: { code?: string; message?: string };
          }
        | null;
      if (!res.ok) {
        throw new AiClientError(
          data?.error?.code ?? 'REQUEST_FAILED',
          res.status,
          data?.error?.message ?? `HTTP ${res.status}`,
        );
      }
      if (!data?.imageDataUrl) {
        throw new AiClientError('IMAGE_MISSING', 502, 'No image returned');
      }
      const file = dataUrlToFile(data.imageDataUrl, 'ai-meme.png');
      const list = Array.isArray(data.suggestions) ? data.suggestions : [];
      this.suggestions = list;
      this.activeSuggestionIndex = list.length ? 0 : null;
      if (typeof data.remainingDaily === 'number') {
        this.remainingDailyImage = data.remainingDaily;
      }
      return { file, suggestions: list };
    } finally {
      this.busyGenerate = false;
    }
  }
}

export const ai = new AiStore();
