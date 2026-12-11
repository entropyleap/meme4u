import { describe, expect, it } from 'vitest';
import { wrapText } from './wrap';

const measure = (text: string) => [...text].length;

describe('wrapText', () => {
  it('breaks latin text at spaces', () => {
    expect(wrapText('one does not simply', 9, measure)).toEqual(['one does', 'not', 'simply']);
  });

  it('keeps explicit line breaks and empty lines', () => {
    expect(wrapText('top\n\nbottom', 20, measure)).toEqual(['top', '', 'bottom']);
  });

  it('breaks CJK text at any character', () => {
    expect(wrapText('我就是一个梗图', 3, measure)).toEqual(['我就是', '一个梗', '图']);
  });

  it('never starts a line with closing punctuation', () => {
    expect(wrapText('你好，世界', 2, measure)).toEqual(['你', '好，', '世界']);
  });

  it('mixes CJK and latin words', () => {
    expect(wrapText('我爱 meme 图', 5, measure)).toEqual(['我爱', 'meme', '图']);
  });

  it('force-breaks a word longer than the line', () => {
    expect(wrapText('abcdefghij', 4, measure)).toEqual(['abcd', 'efgh', 'ij']);
  });

  it('returns a single empty line for empty text', () => {
    expect(wrapText('', 10, measure)).toEqual(['']);
  });
});
