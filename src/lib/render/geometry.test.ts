import { describe, expect, it } from 'vitest';
import type { Layer } from '../model/types';
import { angleFrom, docSize, hitTest, normalizeAngle, snap, snapAngle, toLocal } from './geometry';

const box = (id: string, extra: Partial<Layer> = {}): Layer => ({
  id,
  type: 'image',
  assetId: 'a',
  x: 50,
  y: 50,
  width: 20,
  height: 10,
  rotation: 0,
  hidden: false,
  locked: false,
  ...extra,
}) as Layer;

const sizeOf = (layer: Layer) => ({ width: layer.width, height: layer.type === 'image' ? layer.height : 10 });

describe('geometry', () => {
  it('adds caption padding to the document height', () => {
    expect(
      docSize({
        background: { kind: 'blank', color: '#fff', width: 100, height: 80 },
        padding: { top: 20, bottom: 10, color: '#fff' },
        layers: [],
      }),
    ).toEqual({ width: 100, height: 110 });
  });

  it('maps points into rotated local space', () => {
    const local = toLocal({ x: 50, y: 40 }, { x: 50, y: 50, rotation: 90 });
    expect(local.x).toBeCloseTo(-10);
    expect(local.y).toBeCloseTo(0);
  });

  it('hits the topmost visible unlocked layer', () => {
    const layers = [box('bottom'), box('top'), box('hidden', { hidden: true })];
    expect(hitTest(layers, sizeOf, { x: 55, y: 52 })?.id).toBe('top');
    expect(hitTest(layers, sizeOf, { x: 0, y: 0 })).toBeNull();
    expect(hitTest([box('locked', { locked: true })], sizeOf, { x: 50, y: 50 })).toBeNull();
  });

  it('respects rotation when hit testing', () => {
    const rotated = box('r', { rotation: 90 });
    expect(hitTest([rotated], sizeOf, { x: 50, y: 58 })?.id).toBe('r');
    expect(hitTest([rotated], sizeOf, { x: 58, y: 50 })).toBeNull();
  });

  it('snaps to the closest target within the threshold', () => {
    expect(snap(97, [100, 50], 5)).toEqual({ value: 100, target: 100 });
    expect(snap(90, [100], 5)).toEqual({ value: 90, target: null });
  });

  it('measures angles with up as zero', () => {
    expect(angleFrom({ x: 0, y: 0 }, { x: 0, y: -10 })).toBeCloseTo(0);
    expect(angleFrom({ x: 0, y: 0 }, { x: 10, y: 0 })).toBeCloseTo(90);
  });

  it('normalizes and snaps angles', () => {
    expect(normalizeAngle(270)).toBe(-90);
    expect(normalizeAngle(-180)).toBe(-180);
    expect(snapAngle(88, null)).toBe(90);
    expect(snapAngle(80, null)).toBe(80);
    expect(snapAngle(22, 15)).toBe(15);
  });
});
