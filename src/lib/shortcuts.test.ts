import { describe, expect, it } from 'vitest';
import { isEditableTarget, shortcutFor } from './shortcuts';

const key = (k: string, mods: Partial<KeyboardEvent> = {}) => ({
  key: k,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  altKey: false,
  ...mods,
});

describe('shortcutFor', () => {
  it('maps undo and redo', () => {
    expect(shortcutFor(key('z', { ctrlKey: true }))).toEqual({ type: 'undo' });
    expect(shortcutFor(key('Z', { metaKey: true, shiftKey: true }))).toEqual({ type: 'redo' });
    expect(shortcutFor(key('y', { ctrlKey: true }))).toEqual({ type: 'redo' });
  });

  it('maps editing keys', () => {
    expect(shortcutFor(key('Delete'))).toEqual({ type: 'delete' });
    expect(shortcutFor(key('Backspace'))).toEqual({ type: 'delete' });
    expect(shortcutFor(key('d', { ctrlKey: true }))).toEqual({ type: 'duplicate' });
    expect(shortcutFor(key('Escape'))).toEqual({ type: 'deselect' });
  });

  it('nudges by 1 or 10 pixels', () => {
    expect(shortcutFor(key('ArrowLeft'))).toEqual({ type: 'nudge', dx: -1, dy: 0 });
    expect(shortcutFor(key('ArrowDown', { shiftKey: true }))).toEqual({ type: 'nudge', dx: 0, dy: 10 });
  });

  it('ignores unrelated keys', () => {
    expect(shortcutFor(key('a'))).toBeNull();
    expect(shortcutFor(key('v', { ctrlKey: true }))).toBeNull();
  });
});

describe('isEditableTarget', () => {
  const el = (tagName: string, extra: Record<string, unknown> = {}) => ({ tagName, isContentEditable: false, ...extra }) as unknown as EventTarget;

  it('treats text fields as editable', () => {
    expect(isEditableTarget(el('TEXTAREA'))).toBe(true);
    expect(isEditableTarget(el('INPUT', { type: 'text' }))).toBe(true);
    expect(isEditableTarget(el('INPUT', { type: 'number' }))).toBe(true);
    expect(isEditableTarget(el('DIV', { isContentEditable: true }))).toBe(true);
  });

  it('lets shortcuts through on buttons', () => {
    expect(isEditableTarget(el('BUTTON'))).toBe(false);
    expect(isEditableTarget(el('INPUT', { type: 'checkbox' }))).toBe(false);
    expect(isEditableTarget(el('INPUT', { type: 'range' }))).toBe(true);
    expect(isEditableTarget(null)).toBe(false);
  });
});
