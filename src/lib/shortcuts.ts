/** True when keyboard input belongs to a text field and global shortcuts must stand aside. */
export function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || typeof (target as HTMLElement).tagName !== 'string') return false;
  const element = target as HTMLElement;
  if (element.isContentEditable) return true;
  const tag = element.tagName.toLowerCase();
  if (tag === 'textarea' || tag === 'select') return true;
  if (tag !== 'input') return false;
  const type = ((element as HTMLInputElement).type || 'text').toLowerCase();
  return !['button', 'checkbox', 'radio', 'color', 'file', 'submit', 'reset'].includes(type);
}

export type ShortcutAction =
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'delete' }
  | { type: 'duplicate' }
  | { type: 'deselect' }
  | { type: 'nudge'; dx: number; dy: number };

type KeyLike = Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'altKey'>;

export function shortcutFor(event: KeyLike): ShortcutAction | null {
  const mod = event.ctrlKey || event.metaKey;
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  if (mod && !event.altKey) {
    if (key === 'z') return event.shiftKey ? { type: 'redo' } : { type: 'undo' };
    if (key === 'y') return { type: 'redo' };
    if (key === 'd') return { type: 'duplicate' };
    return null;
  }
  if (event.altKey) return null;
  if (key === 'Delete' || key === 'Backspace') return { type: 'delete' };
  if (key === 'Escape') return { type: 'deselect' };
  const step = event.shiftKey ? 10 : 1;
  if (key === 'ArrowLeft') return { type: 'nudge', dx: -step, dy: 0 };
  if (key === 'ArrowRight') return { type: 'nudge', dx: step, dy: 0 };
  if (key === 'ArrowUp') return { type: 'nudge', dx: 0, dy: -step };
  if (key === 'ArrowDown') return { type: 'nudge', dx: 0, dy: step };
  return null;
}
