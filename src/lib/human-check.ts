/**
 * Mirrors the server rule (server/byok-hosts.ts): BYOK calls to the preset providers need no human check, any other
 * HTTPS host needs a Cloudflare Turnstile token. A test keeps this list equal to the server list and the UI presets.
 */
export const PRESET_BYOK_HOSTS: readonly string[] = [
  'api.deepseek.com',
  'openrouter.ai',
  'api.siliconflow.cn',
  'api.openai.com',
  'dashscope.aliyuncs.com',
];

const DEFAULT_BASE_URL = 'https://api.openai.com/v1';

export type HumanCheckRequirement = 'none' | 'required' | 'unavailable';

export interface HumanCheckInput {
  byokEnabled: boolean;
  baseUrl: string;
  apiKey: string;
  imageBaseUrl: string;
  imageApiKey: string;
  /** Public Turnstile site key reported by the server, or null when Turnstile is not configured. */
  siteKey: string | null;
}

export function isPresetHost(baseUrl: string): boolean {
  try {
    return PRESET_BYOK_HOSTS.includes(new URL(baseUrl).hostname.toLowerCase());
  } catch {
    return false;
  }
}

function usesCustomHost(input: HumanCheckInput): boolean {
  const apiKey = input.apiKey.trim();
  const mainBase = input.baseUrl.trim() || DEFAULT_BASE_URL;
  const imageBase = input.imageBaseUrl.trim() || mainBase;
  const imageKey = input.imageApiKey.trim() || apiKey;
  if (apiKey && !isPresetHost(mainBase)) return true;
  return Boolean(imageKey) && !isPresetHost(imageBase);
}

/**
 * - 'none': nothing to verify (preset provider, or the site's free tier with Turnstile switched off)
 * - 'required': a Turnstile token must accompany the request
 * - 'unavailable': a custom host was entered but this server has no Turnstile, so the server will refuse it
 */
export function humanCheckRequirement(input: HumanCheckInput): HumanCheckRequirement {
  const byokActive = input.byokEnabled && Boolean(input.apiKey.trim() || input.imageApiKey.trim());
  if (!byokActive) return input.siteKey ? 'required' : 'none';
  if (!usesCustomHost(input)) return 'none';
  return input.siteKey ? 'required' : 'unavailable';
}
