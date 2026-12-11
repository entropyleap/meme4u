import { describe, expect, it } from 'vitest';
import { exportFileName, formatBytes } from './export';
import { fitWithin, isAcceptedImage } from './import';

describe('import helpers', () => {
  it('fits large images within the max side', () => {
    expect(fitWithin(10000, 5000, 8192)).toEqual({ width: 8192, height: 4096 });
    expect(fitWithin(800, 600, 8192)).toEqual({ width: 800, height: 600 });
  });

  it('accepts raster images only', () => {
    expect(isAcceptedImage(new Blob([], { type: 'image/png' }))).toBe(true);
    expect(isAcceptedImage(new Blob([], { type: 'image/svg+xml' }))).toBe(false);
    expect(isAcceptedImage(new Blob([], { type: 'text/plain' }))).toBe(false);
  });
});

describe('export helpers', () => {
  it('builds a timestamped file name', () => {
    const date = new Date(2026, 11, 10, 9, 5, 3);
    expect(exportFileName('png', date)).toBe('meme4u-20261210-090503.png');
    expect(exportFileName('jpeg', date)).toBe('meme4u-20261210-090503.jpg');
  });

  it('formats byte sizes', () => {
    expect(formatBytes(512, 'en')).toBe('512 B');
    expect(formatBytes(1536, 'en')).toBe('1.5 KB');
    expect(formatBytes(3 * 1024 * 1024, 'en')).toBe('3 MB');
  });
});
