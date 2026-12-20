import { afterEach, describe, expect, it } from 'vitest';
import { editor } from './editor.svelte';
import type { TextLayer } from './model/types';

const layer = (id: string): TextLayer => ({
  id,
  type: 'text',
  x: 100,
  y: 100,
  width: 200,
  fontSize: 48,
  text: id,
  rotation: 0,
  hidden: false,
  locked: false,
  font: 'anton',
  lineHeight: 1.15,
  align: 'center',
  uppercase: true,
  fill: '#ffffff',
  stroke: '#000000',
  strokeWidth: 4,
});

afterEach(() => editor.reset());

describe('editor.clearEdits', () => {
  it('removes all layers and padding bars in one undoable step', () => {
    editor.newBlank();
    editor.change((doc) => {
      doc.layers = [layer('a'), layer('b')];
    });
    editor.setPadding({ top: 120, bottom: 80 });
    editor.select('a');
    expect(editor.hasEdits).toBe(true);

    editor.clearEdits();

    expect(editor.doc?.layers).toEqual([]);
    expect(editor.doc?.padding.top).toBe(0);
    expect(editor.doc?.padding.bottom).toBe(0);
    expect(editor.selectedId).toBeNull();
    expect(editor.hasEdits).toBe(false);

    editor.undo();

    expect(editor.doc?.layers.map((item) => item.id)).toEqual(['a', 'b']);
    expect(editor.doc?.padding.top).toBe(120);
    expect(editor.doc?.padding.bottom).toBe(80);
  });

  it('does nothing when there is no document or nothing to clear', () => {
    editor.clearEdits();
    expect(editor.doc).toBeNull();

    editor.newBlank();
    editor.clearEdits();
    expect(editor.canUndo).toBe(false);
  });
});
