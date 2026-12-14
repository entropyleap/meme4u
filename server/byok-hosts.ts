/**
 * BYOK requests make the server POST to a caller-chosen host, so an unrestricted base URL turns the server into an
 * open relay. Only the providers offered as presets in the UI are accepted; operators can add more via BYOK_EXTRA_HOSTS.
 */
export const PRESET_BYOK_HOSTS: readonly string[] = [
  'api.deepseek.com',
  'openrouter.ai',
  'api.siliconflow.cn',
  'api.openai.com',
  'dashscope.aliyuncs.com',
];

export function isByokHostAllowed(baseUrl: string, extraHosts: readonly string[] = []): boolean {
  let url: URL;
  try {
    url = new URL(baseUrl);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443')) return false;
  const host = url.hostname.toLowerCase();
  return PRESET_BYOK_HOSTS.includes(host) || extraHosts.includes(host);
}
