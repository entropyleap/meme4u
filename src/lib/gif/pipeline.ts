import type { MemeDoc } from '../model/types';
import { docSize } from '../render/geometry';
import { drawScene } from '../render/render';
import { decimateDelays, type GifHeaderInfo } from './types';

export interface DecodedGifFrame {
  bitmap: ImageBitmap;
  delay: number;
}

export interface DecodedGif {
  width: number;
  height: number;
  frames: DecodedGifFrame[];
  hasTransparency: boolean;
}

export interface GifEncodeOptions {
  scale: number;
  frameStride: number;
  maxColors: 64 | 128 | 256;
  hasTransparency: boolean;
  signal?: AbortSignal;
  onProgress?: (ratio: number) => void;
}

let reqCounter = 0;

function runDecodeWorker<T>(payload: Record<string, unknown>, transfer: Transferable[]): Promise<T> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./decode.worker.ts', import.meta.url), { type: 'module' });
    const id = ++reqCounter;
    worker.onmessage = (event: MessageEvent<{ id: number; ok: boolean; error?: string } & T>) => {
      if (event.data.id !== id) return;
      worker.terminate();
      if (event.data.ok) resolve(event.data);
      else reject(new Error(event.data.error ?? 'GIF decode failed'));
    };
    worker.onerror = (err) => {
      worker.terminate();
      reject(new Error(err.message || 'GIF worker error'));
    };
    worker.postMessage({ id, ...payload }, transfer);
  });
}

export async function inspectGif(file: Blob): Promise<GifHeaderInfo> {
  const buffer = await file.arrayBuffer();
  const res = await runDecodeWorker<{ info: GifHeaderInfo }>({ type: 'inspect', buffer }, [buffer]);
  return res.info;
}

export async function decodeGif(
  file: Blob,
  options: { targetWidth?: number; targetHeight?: number; stride?: number } = {},
): Promise<DecodedGif> {
  const buffer = await file.arrayBuffer();
  const stride = Math.max(1, options.stride ?? 1);
  const res = await runDecodeWorker<{
    width: number;
    height: number;
    hasTransparency: boolean;
    frames: { rgba: Uint8ClampedArray; delay: number }[];
  }>({ type: 'decode', buffer, stride }, [buffer]);

  const outW = options.targetWidth ?? res.width;
  const outH = options.targetHeight ?? res.height;
  const resize = outW !== res.width || outH !== res.height;

  const frames: DecodedGifFrame[] = [];
  try {
    for (const raw of res.frames) {
      const clamped = new Uint8ClampedArray(raw.rgba.buffer as ArrayBuffer, raw.rgba.byteOffset, raw.rgba.byteLength);
      const imageData = new ImageData(clamped, res.width, res.height);
      const bitmap = resize
        ? await createImageBitmap(imageData, { resizeWidth: outW, resizeHeight: outH, resizeQuality: 'high' })
        : await createImageBitmap(imageData);
      frames.push({ bitmap, delay: raw.delay });
    }
  } catch (error) {
    for (const f of frames) f.bitmap.close();
    throw error;
  }

  return { width: outW, height: outH, frames, hasTransparency: res.hasTransparency };
}

const yieldMain = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/**
 * Encode an animated GIF in a Web Worker using a sampled global palette and frame-by-frame backpressure,
 * yielding the main thread between frames so progress updates and cancellation remain responsive.
 */
export async function encodeGif(
  doc: MemeDoc,
  sourceFrames: readonly DecodedGifFrame[],
  imageLookup: (assetId: string, frameIndex: number) => CanvasImageSource | undefined,
  options: GifEncodeOptions,
): Promise<Blob> {
  const { signal, onProgress } = options;
  const checkAbort = () => {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  };
  checkAbort();

  const indexedSource = sourceFrames.map((f, idx) => ({ idx, delay: f.delay }));
  const chosen = decimateDelays(indexedSource, options.frameStride);
  if (chosen.length === 0) throw new Error('No frames to encode');

  const baseSize = docSize(doc);
  const scale = Math.min(1, Math.max(0.1, options.scale));
  const outWidth = Math.max(1, Math.round(baseSize.width * scale));
  const outHeight = Math.max(1, Math.round(baseSize.height * scale));
  // Effective scale uses exact ratio to avoid 1px rounding gaps on canvas edges.
  const drawScale = outWidth / baseSize.width;

  const canvas = document.createElement('canvas');
  canvas.width = outWidth;
  canvas.height = outHeight;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('canvas');

  const worker = new Worker(new URL('./encode.worker.ts', import.meta.url), { type: 'module' });
  const onAbort = () => worker.terminate();
  signal?.addEventListener('abort', onAbort, { once: true });

  const waitMessage = <T extends { type: string; error?: string }>(expectedType: string): Promise<T> =>
    new Promise((resolve, reject) => {
      const cleanup = () => {
        worker.onmessage = null;
        worker.onerror = null;
      };
      worker.onmessage = (event: MessageEvent<T>) => {
        if (event.data.type === 'error') {
          cleanup();
          reject(new Error(event.data.error ?? 'GIF encode error'));
          return;
        }
        if (event.data.type === expectedType) {
          cleanup();
          resolve(event.data);
        }
      };
      worker.onerror = (err) => {
        cleanup();
        reject(new Error(err.message || 'GIF encoder worker error'));
      };
    });

  const renderFrameRgba = (sourceIndex: number): Uint8ClampedArray => {
    drawScene(ctx, doc, {
      image: (assetId) => imageLookup(assetId, sourceIndex),
      scale: drawScale,
      opaque: !options.hasTransparency,
    });
    return ctx.getImageData(0, 0, outWidth, outHeight).data;
  };

  try {
    onProgress?.(0.02);
    // Phase 1: sample up to 10 evenly spaced frames to build one flicker-free global palette.
    const sampleCount = Math.min(chosen.length, 10);
    const sampleStride = Math.max(1, Math.floor((outWidth * outHeight * sampleCount) / 260_000));
    const sampleChunks: Uint8ClampedArray[] = [];
    let totalSampleBytes = 0;

    for (let s = 0; s < sampleCount; s++) {
      checkAbort();
      const pickPos = sampleCount === 1 ? 0 : Math.round((s * (chosen.length - 1)) / (sampleCount - 1));
      const rgba = renderFrameRgba(chosen[pickPos]!.idx);
      if (sampleStride <= 1) {
        sampleChunks.push(rgba);
        totalSampleBytes += rgba.byteLength;
      } else {
        const pixelCount = Math.ceil((outWidth * outHeight) / sampleStride);
        const sub = new Uint8ClampedArray(pixelCount * 4);
        let dst = 0;
        for (let p = 0; p < outWidth * outHeight; p += sampleStride) {
          const src = p * 4;
          sub[dst++] = rgba[src]!;
          sub[dst++] = rgba[src + 1]!;
          sub[dst++] = rgba[src + 2]!;
          sub[dst++] = rgba[src + 3]!;
        }
        sampleChunks.push(sub);
        totalSampleBytes += sub.byteLength;
      }
      onProgress?.(0.02 + ((s + 1) / sampleCount) * 0.13);
      await yieldMain();
    }

    checkAbort();
    const combinedSample = new Uint8ClampedArray(totalSampleBytes);
    let offset = 0;
    for (const chunk of sampleChunks) {
      combinedSample.set(chunk, offset);
      offset += chunk.byteLength;
    }

    const readyPromise = waitMessage<{ type: 'ready' }>('ready');
    worker.postMessage(
      {
        type: 'init',
        width: outWidth,
        height: outHeight,
        maxColors: options.maxColors,
        transparent: options.hasTransparency,
        sampleRgba: combinedSample,
      },
      [combinedSample.buffer],
    );
    await readyPromise;

    // Phase 2: stream frames one by one with backpressure and main-thread yields.
    for (let i = 0; i < chosen.length; i++) {
      checkAbort();
      const entry = chosen[i]!;
      const rgba = renderFrameRgba(entry.idx);
      const ackPromise = waitMessage<{ type: 'ack'; index: number }>('ack');
      worker.postMessage({ type: 'frame', index: i, rgba, delay: entry.delay }, [rgba.buffer]);
      await ackPromise;
      onProgress?.(0.15 + ((i + 1) / chosen.length) * 0.82);
      if (i % 2 === 1) await yieldMain();
    }

    checkAbort();
    const donePromise = waitMessage<{ type: 'done'; bytes: Uint8Array }>('done');
    worker.postMessage({ type: 'finish' });
    const { bytes } = await donePromise;
    onProgress?.(1);
    return new Blob([bytes.buffer as ArrayBuffer], { type: 'image/gif' });
  } finally {
    signal?.removeEventListener('abort', onAbort);
    worker.terminate();
    canvas.width = canvas.height = 0;
  }
}
