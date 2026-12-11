import { describe, expect, it } from 'vitest';
import {
  checkStickerLimits,
  MAX_STICKER_BYTES,
  MAX_STICKER_COUNT,
  MAX_STICKER_TOTAL_BYTES,
} from './store';

describe('personal sticker limits', () => {
  it('accepts stickers within count, single-size, and total-size budgets', () => {
    expect(checkStickerLimits([], 100_000)).toBeNull();
    expect(checkStickerLimits([{ size: 1_000_000 }], 2_000_000)).toBeNull();
  });

  it('rejects when count reaches MAX_STICKER_COUNT', () => {
    const full = Array.from({ length: MAX_STICKER_COUNT }, () => ({ size: 1024 }));
    expect(checkStickerLimits(full, 1024)).toBe('countLimit');
  });

  it('rejects a single sticker over MAX_STICKER_BYTES', () => {
    expect(checkStickerLimits([], MAX_STICKER_BYTES + 1)).toBe('sizeLimit');
  });

  it('rejects when total storage exceeds MAX_STICKER_TOTAL_BYTES', () => {
    const nearFull = Array.from({ length: 12 }, () => ({ size: MAX_STICKER_BYTES }));
    expect(checkStickerLimits(nearFull, 1024)).toBe('totalLimit');
  });
});
