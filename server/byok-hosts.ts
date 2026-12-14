/**
 * BYOK makes the server POST to a caller-chosen host. Hosts of the preset providers (and operator-listed extra hosts) are
 * trusted. Any other public HTTPS host is 'custom': it is only called after a Turnstile check, so the server cannot be
 * used as an anonymous open relay. Anything that is not plain HTTPS on 443 without userinfo is 'invalid' and never called.
 */
export const PRESET_BYOK_HOSTS: readonly string[] = [
  'api.deepseek.com',
  'openrouter.ai',
  'api.siliconflow.cn',
  'api.openai.com',
  'dashscope.aliyuncs.com',
];

export type ByokHostKind = 'trusted' | 'custom' | 'invalid';

export function classifyByokHost(baseUrl: string, extraHosts: readonly string[] = []): ByokHostKind {
  let url: URL;
  try {
    url = new URL(baseUrl);
  } catch {
    return 'invalid';
  }
  if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443')) return 'invalid';
  const host = url.hostname.toLowerCase();
  return PRESET_BYOK_HOSTS.includes(host) || extraHosts.includes(host) ? 'trusted' : 'custom';
}
