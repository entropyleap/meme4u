import { parseAllowedOrigins } from './origin.js';

export type ImageProtocol = 'auto' | 'images' | 'chat';

export interface ServerConfig {
  host: string;
  port: number;
  staticDir: string;
  trustedIpHeader: string;
  allowedOrigins: string[];
  aiBaseUrl: string;
  aiApiKey: string;
  aiVisionModel: string;
  aiImageBaseUrl: string;
  aiImageApiKey: string;
  aiImageModel: string;
  aiImageProtocol: ImageProtocol;
  turnstileSiteKey: string;
  turnstileSecretKey: string;
  rateLimitPerMinute: number;
  byokRateLimitPerMinute: number;
  /** Extra hostnames BYOK may call besides the preset providers (BYOK_EXTRA_HOSTS, comma separated). */
  byokExtraHosts: string[];
  captionDailyLimitPerIp: number;
  imageDailyLimitPerIp: number;
  globalCaptionDailyLimit: number;
  globalImageDailyLimit: number;
  maxConcurrency: number;
}

function intEnv(env: NodeJS.ProcessEnv, key: string, fallback: number, min = 1, max = 100_000): number {
  const raw = env[key]?.trim();
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

function cleanUrl(raw: string | undefined): string {
  const trimmed = (raw ?? '').trim().replace(/\/+$/, '');
  return trimmed;
}

function parseProtocol(raw: string | undefined): ImageProtocol {
  const v = (raw ?? '').trim().toLowerCase();
  if (v === 'images' || v === 'chat' || v === 'auto') return v;
  return 'auto';
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  const aiBaseUrl = cleanUrl(env.AI_BASE_URL) || 'https://api.openai.com/v1';
  const aiApiKey = (env.AI_API_KEY ?? '').trim();
  const aiVisionModel = (env.AI_VISION_MODEL ?? '').trim() || 'gpt-4o-mini';

  const aiImageBaseUrl = cleanUrl(env.AI_IMAGE_BASE_URL) || aiBaseUrl;
  const aiImageApiKey = (env.AI_IMAGE_API_KEY ?? '').trim() || aiApiKey;
  const aiImageModel = (env.AI_IMAGE_MODEL ?? '').trim();

  return {
    host: (env.HOST ?? '').trim() || '0.0.0.0',
    port: intEnv(env, 'PORT', 8789, 1, 65535),
    staticDir: (env.STATIC_DIR ?? '').trim() || 'dist',
    trustedIpHeader: (env.TRUSTED_IP_HEADER ?? '').trim().toLowerCase() || 'cf-connecting-ip',
    allowedOrigins: parseAllowedOrigins(env.ALLOWED_ORIGINS),
    aiBaseUrl,
    aiApiKey,
    aiVisionModel,
    aiImageBaseUrl,
    aiImageApiKey,
    aiImageModel,
    aiImageProtocol: parseProtocol(env.AI_IMAGE_PROTOCOL),
    turnstileSiteKey: (env.TURNSTILE_SITE_KEY ?? '').trim(),
    turnstileSecretKey: (env.TURNSTILE_SECRET_KEY ?? '').trim(),
    rateLimitPerMinute: intEnv(env, 'AI_RATE_LIMIT_PER_MIN', 6, 1, 120),
    byokExtraHosts: (env.BYOK_EXTRA_HOSTS ?? '').split(',').map((h) => h.trim().toLowerCase()).filter(Boolean),
    byokRateLimitPerMinute: intEnv(env, 'AI_BYOK_RATE_LIMIT_PER_MIN', 20, 1, 240),
    captionDailyLimitPerIp: intEnv(env, 'AI_CAPTION_DAILY_LIMIT', 20, 1, 5000),
    imageDailyLimitPerIp: intEnv(env, 'AI_IMAGE_DAILY_LIMIT', 5, 1, 1000),
    globalCaptionDailyLimit: intEnv(env, 'AI_GLOBAL_CAPTION_DAILY_LIMIT', 300, 1, 100_000),
    globalImageDailyLimit: intEnv(env, 'AI_GLOBAL_IMAGE_DAILY_LIMIT', 60, 1, 50_000),
    maxConcurrency: intEnv(env, 'AI_MAX_CONCURRENCY', 4, 1, 32),
  };
}

export function isSiteCaptionEnabled(config: ServerConfig): boolean {
  return Boolean(config.aiApiKey && config.aiBaseUrl && config.aiVisionModel);
}

export function isSiteImageEnabled(config: ServerConfig): boolean {
  return Boolean(config.aiImageApiKey && config.aiImageBaseUrl && config.aiImageModel);
}
