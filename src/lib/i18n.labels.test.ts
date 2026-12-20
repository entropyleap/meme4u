import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = readFileSync(new URL('./i18n.svelte.ts', import.meta.url), 'utf8');

/** Reads a message from the zh table, which starts after `const zh`. */
function zhLabel(key: string): string {
  const zh = source.slice(source.indexOf('const zh'));
  const match = zh.match(new RegExp(`'${key.replace(/\./g, '\\.')}': '([^']*)'`));
  if (!match?.[1]) throw new Error(`missing zh label for ${key}`);
  return match[1];
}

describe('Chinese action labels', () => {
  it('calls redo 「重做」 and reset edits 「重置」, so the two buttons are not mixed up', () => {
    expect(zhLabel('action.redo')).toBe('重做');
    expect(zhLabel('shortcut.redo')).toBe('重做');
    expect(zhLabel('action.resetEdits')).toBe('重置');
    expect(zhLabel('action.redo')).not.toBe(zhLabel('action.resetEdits'));
  });
});
