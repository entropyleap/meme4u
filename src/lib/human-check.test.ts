import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PRESET_BYOK_HOSTS as SERVER_HOSTS } from '../../server/byok-hosts';
import { humanCheckRequirement, isPresetHost, PRESET_BYOK_HOSTS, type HumanCheckInput } from './human-check';

const base: HumanCheckInput = {
  byokEnabled: true,
  baseUrl: 'https://api.openai.com/v1',
  apiKey: 'sk-x',
  imageBaseUrl: '',
  imageApiKey: '',
  siteKey: 'site-key',
};

describe('humanCheckRequirement', () => {
  it('needs nothing for preset providers, even when Turnstile is configured', () => {
    expect(humanCheckRequirement(base)).toBe('none');
    expect(humanCheckRequirement({ ...base, baseUrl: 'https://openrouter.ai/api/v1', siteKey: null })).toBe('none');
    expect(humanCheckRequirement({ ...base, baseUrl: '' })).toBe('none');
  });

  it('requires Turnstile for a custom base URL or a custom image base URL', () => {
    expect(humanCheckRequirement({ ...base, baseUrl: 'https://llm.customer.example/v1' })).toBe('required');
    expect(humanCheckRequirement({ ...base, imageBaseUrl: 'https://img.customer.example/v1' })).toBe('required');
    expect(humanCheckRequirement({ ...base, baseUrl: 'https://api.openai.com.evil.example/v1' })).toBe('required');
  });

  it('is unavailable (not silently broken) when a custom host is used but the server has no site key', () => {
    expect(humanCheckRequirement({ ...base, baseUrl: 'https://llm.customer.example/v1', siteKey: null })).toBe('unavailable');
  });

  it('ignores a custom text host when only an image key is set, and the settings of a disabled BYOK', () => {
    expect(humanCheckRequirement({ ...base, apiKey: '', imageApiKey: 'sk-img', baseUrl: 'https://llm.customer.example/v1', imageBaseUrl: 'https://api.siliconflow.cn/v1' })).toBe('none');
    expect(humanCheckRequirement({ ...base, byokEnabled: false, baseUrl: 'https://llm.customer.example/v1', siteKey: null })).toBe('none');
  });

  it('falls back to the site free tier rule when no BYOK key is entered', () => {
    expect(humanCheckRequirement({ ...base, apiKey: '' })).toBe('required');
    expect(humanCheckRequirement({ ...base, apiKey: '', siteKey: null })).toBe('none');
  });

  it('treats malformed URLs as non-preset', () => {
    expect(isPresetHost('not a url')).toBe(false);
  });
});

describe('preset host lists stay in sync', () => {
  it('client list equals server list and the hosts of the UI presets', () => {
    expect([...PRESET_BYOK_HOSTS].sort()).toEqual([...SERVER_HOSTS].sort());
    const source = readFileSync(new URL('./ai.svelte.ts', import.meta.url), 'utf8');
    const block = source.slice(source.indexOf('AI_PRESETS'), source.indexOf('BYOK_STORAGE_KEY'));
    const hosts = [...block.matchAll(/baseUrl:\s*'https:\/\/([^/']+)/g)].map((m) => m[1]);
    expect(hosts.sort()).toEqual([...PRESET_BYOK_HOSTS].sort());
  });
});
