import type { Layer, MemeDoc, Size } from '../model/types';

export interface Point {
  x: number;
  y: number;
}

export function docSize(doc: MemeDoc): Size {
  return {
    width: doc.background.width,
    height: doc.background.height + doc.padding.top + doc.padding.bottom,
  };
}

const RAD = Math.PI / 180;

/** Convert a document point into the layer's unrotated local space, centered on the layer. */
export function toLocal(point: Point, layer: Pick<Layer, 'x' | 'y' | 'rotation'>): Point {
  const dx = point.x - layer.x;
  const dy = point.y - layer.y;
  const cos = Math.cos(-layer.rotation * RAD);
  const sin = Math.sin(-layer.rotation * RAD);
  return { x: dx * cos - dy * sin, y: dx * sin + dy * cos };
}

/** Topmost visible, unlocked layer under the point. */
export function hitTest(layers: readonly Layer[], sizeOf: (layer: Layer) => Size, point: Point): Layer | null {
  for (let i = layers.length - 1; i >= 0; i--) {
    const layer = layers[i]!;
    if (layer.hidden || layer.locked) continue;
    const { width, height } = sizeOf(layer);
    const local = toLocal(point, layer);
    if (Math.abs(local.x) <= width / 2 && Math.abs(local.y) <= height / 2) return layer;
  }
  return null;
}

/** Snap value to the closest target within threshold. */
export function snap(value: number, targets: readonly number[], threshold: number): { value: number; target: number | null } {
  let best: number | null = null;
  for (const target of targets) {
    if (Math.abs(value - target) <= threshold && (best === null || Math.abs(value - target) < Math.abs(value - best))) {
      best = target;
    }
  }
  return { value: best ?? value, target: best };
}

/** Pointer angle around a center, measured so that straight up is 0°. */
export function angleFrom(center: Point, point: Point): number {
  return Math.atan2(point.y - center.y, point.x - center.x) / RAD + 90;
}

export function normalizeAngle(degrees: number): number {
  const wrapped = ((((degrees + 180) % 360) + 360) % 360) - 180;
  return Object.is(wrapped, -0) ? 0 : wrapped;
}

export function snapAngle(degrees: number, step: number | null, threshold = 4): number {
  if (step) return normalizeAngle(Math.round(degrees / step) * step);
  const nearest = Math.round(degrees / 90) * 90;
  return normalizeAngle(Math.abs(degrees - nearest) <= threshold ? nearest : degrees);
}
