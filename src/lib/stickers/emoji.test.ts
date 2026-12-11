import { describe, expect, it } from 'vitest';
import { emojiLabel, emojiUrl, expandSearchTerms, filterEmoji, type EmojiItem } from './emoji';

const sample: EmojiItem[] = [
  { id: 'face-with-tears-of-joy', c: 0 },
  { id: 'clown-face', c: 0 },
  { id: 'skull', c: 0 },
  { id: 'thumbs-up', c: 1 },
  { id: 'fire', c: 2 },
  { id: 'dog-face', c: 2 },
  { id: 'hot-beverage', c: 3 },
];

describe('emoji search and helpers', () => {
  it('builds relative same-origin SVG URLs and readable labels', () => {
    expect(emojiUrl('clown-face')).toBe('./emoji/svg/clown-face.svg');
    expect(emojiLabel('clown-face')).toBe('clown face');
  });

  it('filters by category when query is empty', () => {
    expect(filterEmoji(sample, '', null)).toHaveLength(sample.length);
    expect(filterEmoji(sample, '', 0).map((item) => item.id)).toEqual([
      'face-with-tears-of-joy',
      'clown-face',
      'skull',
    ]);
  });

  it('matches multi-word English queries with AND semantics', () => {
    expect(filterEmoji(sample, 'tears joy', null).map((item) => item.id)).toEqual(['face-with-tears-of-joy']);
    expect(filterEmoji(sample, 'clown fire', null)).toEqual([]);
  });

  it('expands Chinese meme keywords to matching emojis', () => {
    expect(expandSearchTerms('小丑')).toContain('clown');
    expect(filterEmoji(sample, '笑哭', null).map((item) => item.id)).toEqual(['face-with-tears-of-joy']);
    expect(filterEmoji(sample, '小丑', null).map((item) => item.id)).toEqual(['clown-face']);
    expect(filterEmoji(sample, '火', null).map((item) => item.id)).toEqual(['fire']);
    expect(filterEmoji(sample, '咖啡', null).map((item) => item.id)).toEqual(['hot-beverage']);
  });
});
