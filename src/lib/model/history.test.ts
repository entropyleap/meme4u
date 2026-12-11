import { describe, expect, it } from 'vitest';
import { History } from './history';

describe('History', () => {
  it('undoes and redoes in order', () => {
    const history = new History<number>();
    history.checkpoint(0);
    history.checkpoint(1);
    expect(history.undo(2)).toBe(1);
    expect(history.undo(1)).toBe(0);
    expect(history.undo(0)).toBeNull();
    expect(history.redo(0)).toBe(1);
    expect(history.redo(1)).toBe(2);
    expect(history.redo(2)).toBeNull();
  });

  it('drops the redo stack after a new change', () => {
    const history = new History<number>();
    history.checkpoint(0);
    history.undo(1);
    history.checkpoint(0);
    expect(history.canRedo).toBe(false);
  });

  it('merges checkpoints with the same key inside the window', () => {
    let now = 0;
    const history = new History<string>({ mergeWindowMs: 500, now: () => now });
    history.checkpoint('a', 'text:1');
    now = 200;
    history.checkpoint('ab', 'text:1');
    now = 900;
    history.checkpoint('abc', 'text:1');
    expect(history.undo('abcd')).toBe('abc');
    expect(history.undo('abc')).toBe('a');
    expect(history.canUndo).toBe(false);
  });

  it('caps the number of steps', () => {
    const history = new History<number>({ limit: 2 });
    history.checkpoint(0);
    history.checkpoint(1);
    history.checkpoint(2);
    expect(history.undo(3)).toBe(2);
    expect(history.undo(2)).toBe(1);
    expect(history.undo(1)).toBeNull();
  });
});
