export const MAX_GIF_FRAMES = 300;
export const MAX_GIF_SIDE = 1080;
export const MAX_GIF_MEMORY_BYTES = 160 * 1024 * 1024;
export const SAFE_GIF_SIDE = 600;

export interface GifHeaderInfo {
  width: number;
  height: number;
  frameCount: number;
  estimatedBytes: number;
}

export interface GifBudgetPlan {
  exceeds: boolean;
  targetWidth: number;
  targetHeight: number;
  frameStride: number;
  keptFrames: number;
  estimatedBytes: number;
}

export interface RawGifPatch {
  dims: { left: number; top: number; width: number; height: number };
  patch: Uint8ClampedArray;
  delay: number;
  disposalType: number;
}

export interface ComposedGifFrame {
  rgba: Uint8ClampedArray;
  delay: number;
}

export interface ComposedGifResult {
  width: number;
  height: number;
  frames: ComposedGifFrame[];
  hasTransparency: boolean;
}

/** Browser GIF convention: missing or <= 10ms delays are clamped to 100ms. */
export function normalizeDelay(rawMs: number | undefined): number {
  if (rawMs === undefined || !Number.isFinite(rawMs) || rawMs <= 10) return 100;
  return Math.round(rawMs);
}

/** Decide whether a GIF fits our decoded RGBA memory budget, and compute a safe downscale/stride plan if not. */
export function planGifBudget(width: number, height: number, frameCount: number): GifBudgetPlan {
  const safeW = Math.max(1, Math.round(width));
  const safeH = Math.max(1, Math.round(height));
  const safeFrames = Math.max(1, Math.round(frameCount));
  const rawBytes = safeW * safeH * 4 * safeFrames;
  const exceeds = safeFrames > MAX_GIF_FRAMES || Math.max(safeW, safeH) > MAX_GIF_SIDE || rawBytes > MAX_GIF_MEMORY_BYTES;

  if (!exceeds) {
    return {
      exceeds: false,
      targetWidth: safeW,
      targetHeight: safeH,
      frameStride: 1,
      keptFrames: safeFrames,
      estimatedBytes: rawBytes,
    };
  }

  let frameStride = Math.max(1, Math.ceil(safeFrames / MAX_GIF_FRAMES));
  let keptFrames = Math.ceil(safeFrames / frameStride);

  const sideCap = Math.min(MAX_GIF_SIDE, Math.max(safeW, safeH) > SAFE_GIF_SIDE ? SAFE_GIF_SIDE : Math.max(safeW, safeH));
  const sideScale = Math.min(1, sideCap / Math.max(safeW, safeH));
  let targetWidth = Math.max(1, Math.round(safeW * sideScale));
  let targetHeight = Math.max(1, Math.round(safeH * sideScale));

  let estimatedBytes = targetWidth * targetHeight * 4 * keptFrames;
  if (estimatedBytes > MAX_GIF_MEMORY_BYTES) {
    const areaScale = Math.sqrt(MAX_GIF_MEMORY_BYTES / estimatedBytes);
    targetWidth = Math.max(1, Math.floor(targetWidth * areaScale));
    targetHeight = Math.max(1, Math.floor(targetHeight * areaScale));
    estimatedBytes = targetWidth * targetHeight * 4 * keptFrames;
  }

  return { exceeds: true, targetWidth, targetHeight, frameStride, keptFrames, estimatedBytes };
}

/**
 * Keep every `stride`-th frame and accumulate dropped frame delays onto the previous kept frame
 * so total animation playback duration remains unchanged.
 */
export function decimateDelays<T extends { delay: number }>(frames: readonly T[], stride: number): T[] {
  const step = Math.max(1, Math.floor(stride));
  if (step === 1 || frames.length <= 1) return frames.map((f) => ({ ...f }));
  const result: T[] = [];
  for (let i = 0; i < frames.length; i++) {
    const frame = frames[i]!;
    if (i % step === 0) {
      result.push({ ...frame });
    } else if (result.length > 0) {
      result[result.length - 1]!.delay += frame.delay;
    }
  }
  return result;
}

/**
 * Composite raw gifuct-js patches onto full logical canvas frames,
 * honoring GIF disposal methods 0/1 (keep), 2 (restore to transparent background), and 3 (restore to previous).
 */
export function compositeFrames(
  width: number,
  height: number,
  rawFrames: readonly RawGifPatch[],
  stride = 1,
): ComposedGifResult {
  const step = Math.max(1, Math.floor(stride));
  const canvas = new Uint8ClampedArray(width * height * 4);
  const frames: ComposedGifFrame[] = [];
  let hasTransparency = false;

  for (let index = 0; index < rawFrames.length; index++) {
    const frame = rawFrames[index]!;
    const { left, top, width: fw, height: fh } = frame.dims;
    const prev = frame.disposalType === 3 ? canvas.slice() : null;

    // Alpha-over patch onto logical canvas (GIF pixels have 0 or 255 alpha).
    const patch = frame.patch;
    for (let py = 0; py < fh; py++) {
      const cy = top + py;
      if (cy < 0 || cy >= height) continue;
      for (let px = 0; px < fw; px++) {
        const cx = left + px;
        if (cx < 0 || cx >= width) continue;
        const pOff = (py * fw + px) * 4;
        const a = patch[pOff + 3] ?? 0;
        if (a === 0) continue;
        const cOff = (cy * width + cx) * 4;
        canvas[cOff] = patch[pOff] ?? 0;
        canvas[cOff + 1] = patch[pOff + 1] ?? 0;
        canvas[cOff + 2] = patch[pOff + 2] ?? 0;
        canvas[cOff + 3] = a;
      }
    }

    const delay = normalizeDelay(frame.delay);
    if (index % step === 0) {
      if (!hasTransparency) {
        for (let i = 3; i < canvas.length; i += 4) {
          if ((canvas[i] ?? 255) < 255) {
            hasTransparency = true;
            break;
          }
        }
      }
      frames.push({ rgba: canvas.slice(), delay });
    } else if (frames.length > 0) {
      frames[frames.length - 1]!.delay += delay;
    }

    // Apply disposal method for the next frame.
    if (frame.disposalType === 2) {
      for (let py = 0; py < fh; py++) {
        const cy = top + py;
        if (cy < 0 || cy >= height) continue;
        for (let px = 0; px < fw; px++) {
          const cx = left + px;
          if (cx < 0 || cx >= width) continue;
          const cOff = (cy * width + cx) * 4;
          canvas[cOff] = 0;
          canvas[cOff + 1] = 0;
          canvas[cOff + 2] = 0;
          canvas[cOff + 3] = 0;
        }
      }
    } else if (frame.disposalType === 3 && prev) {
      canvas.set(prev);
    }
  }

  return { width, height, frames, hasTransparency };
}
