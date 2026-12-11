import { describe, expect, it } from 'vitest';
import {
  compositeFrames,
  decimateDelays,
  MAX_GIF_FRAMES,
  MAX_GIF_MEMORY_BYTES,
  normalizeDelay,
  planGifBudget,
  type RawGifPatch,
} from './types';

function solidPatch(w: number, h: number, r: number, g: number, b: number, a = 255): Uint8ClampedArray {
  const out = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    out[i * 4] = r;
    out[i * 4 + 1] = g;
    out[i * 4 + 2] = b;
    out[i * 4 + 3] = a;
  }
  return out;
}

describe('GIF timing, budget, and frame compositing', () => {
  it('normalizes missing and <= 10ms delays to 100ms per browser convention', () => {
    expect(normalizeDelay(undefined)).toBe(100);
    expect(normalizeDelay(0)).toBe(100);
    expect(normalizeDelay(10)).toBe(100);
    expect(normalizeDelay(20)).toBe(20);
    expect(normalizeDelay(66.7)).toBe(67);
  });

  it('preserves total duration when decimating frames', () => {
    const src = [
      { id: 0, delay: 40 },
      { id: 1, delay: 60 },
      { id: 2, delay: 50 },
      { id: 3, delay: 50 },
      { id: 4, delay: 100 },
    ];
    const total = src.reduce((s, f) => s + f.delay, 0);
    const half = decimateDelays(src, 2);
    expect(half.map((f) => f.id)).toEqual([0, 2, 4]);
    expect(half.map((f) => f.delay)).toEqual([100, 100, 100]);
    expect(half.reduce((s, f) => s + f.delay, 0)).toBe(total);
  });

  it('flags oversized GIFs in budget precheck and computes safe target dimensions/stride', () => {
    const ok = planGifBudget(480, 360, 60);
    expect(ok.exceeds).toBe(false);
    expect(ok.frameStride).toBe(1);

    const huge = planGifBudget(1200, 1200, 450);
    expect(huge.exceeds).toBe(true);
    expect(huge.keptFrames).toBeLessThanOrEqual(MAX_GIF_FRAMES);
    expect(huge.estimatedBytes).toBeLessThanOrEqual(MAX_GIF_MEMORY_BYTES);
    expect(Math.max(huge.targetWidth, huge.targetHeight)).toBeLessThanOrEqual(600);
  });

  it('composites disposal=1 (keep), disposal=2 (clear rect), and disposal=3 (restore previous) accurately', () => {
    const raw: RawGifPatch[] = [
      // Frame 0: red 2x2 full canvas, keep (disposal=1)
      { dims: { left: 0, top: 0, width: 2, height: 2 }, patch: solidPatch(2, 2, 255, 0, 0, 255), delay: 50, disposalType: 1 },
      // Frame 1: green 1x1 at (0,0), clear after (disposal=2)
      { dims: { left: 0, top: 0, width: 1, height: 1 }, patch: solidPatch(1, 1, 0, 255, 0, 255), delay: 50, disposalType: 2 },
      // Frame 2: blue 1x1 at (1,0), restore previous after (disposal=3)
      { dims: { left: 1, top: 0, width: 1, height: 1 }, patch: solidPatch(1, 1, 0, 0, 255, 255), delay: 50, disposalType: 3 },
      // Frame 3: transparent 1x1 at (0,0) so we see state restored before frame 2
      { dims: { left: 0, top: 0, width: 1, height: 1 }, patch: solidPatch(1, 1, 0, 0, 0, 0), delay: 0, disposalType: 1 },
    ];

    const res = compositeFrames(2, 2, raw);
    expect(res.hasTransparency).toBe(true);
    expect(res.frames).toHaveLength(4);
    // Frame 0: (0,0) red
    expect(Array.from(res.frames[0]!.rgba.slice(0, 4))).toEqual([255, 0, 0, 255]);
    // Frame 1: (0,0) green, (1,0) still red
    expect(Array.from(res.frames[1]!.rgba.slice(0, 4))).toEqual([0, 255, 0, 255]);
    expect(Array.from(res.frames[1]!.rgba.slice(4, 8))).toEqual([255, 0, 0, 255]);
    // Frame 2: (0,0) cleared to transparent by disposal=2, (1,0) blue
    expect(Array.from(res.frames[2]!.rgba.slice(0, 4))).toEqual([0, 0, 0, 0]);
    expect(Array.from(res.frames[2]!.rgba.slice(4, 8))).toEqual([0, 0, 255, 255]);
    // Frame 3: restored to pre-Frame-2 state -> (0,0) transparent, (1,0) red, and delay=0 normalized to 100ms
    expect(Array.from(res.frames[3]!.rgba.slice(0, 4))).toEqual([0, 0, 0, 0]);
    expect(Array.from(res.frames[3]!.rgba.slice(4, 8))).toEqual([255, 0, 0, 255]);
    expect(res.frames[3]!.delay).toBe(100);
  });
});
