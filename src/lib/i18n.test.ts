import { describe, expect, it } from 'vitest';
import { resolveLocale } from './i18n.svelte';

describe('resolveLocale', () => {
  it('prefers a stored choice', () => {
    expect(resolveLocale('zh', ['en-US'])).toBe('zh');
  });

  it('follows the browser language', () => {
    expect(resolveLocale(null, ['zh-TW', 'en'])).toBe('zh');
    expect(resolveLocale(null, ['fr', 'en-GB'])).toBe('en');
    expect(resolveLocale('bogus', ['de'])).toBe('en');
  });
});
