import { applyPalette, GIFEncoder, quantize, type PaletteColor } from 'gifenc';

type EncodeMessage =
  | {
      type: 'init';
      width: number;
      height: number;
      maxColors: number;
      transparent: boolean;
      sampleRgba: Uint8ClampedArray;
    }
  | {
      type: 'frame';
      index: number;
      rgba: Uint8ClampedArray;
      delay: number;
    }
  | {
      type: 'finish';
    };

let encoder: ReturnType<typeof GIFEncoder> | null = null;
let palette: PaletteColor[] = [];
let transparent = false;
let transparentIndex = -1;
let outWidth = 0;
let outHeight = 0;

self.onmessage = (event: MessageEvent<EncodeMessage>) => {
  const msg = event.data;
  try {
    if (msg.type === 'init') {
      outWidth = msg.width;
      outHeight = msg.height;
      transparent = msg.transparent;
      const format = transparent ? 'rgba4444' : 'rgb565';
      palette = quantize(
        msg.sampleRgba,
        Math.min(256, Math.max(2, msg.maxColors)),
        transparent ? { format: 'rgba4444', oneBitAlpha: true } : { format: 'rgb565' },
      );
      if (palette.length < 2) {
        palette = transparent
          ? [
              [0, 0, 0, 0],
              [255, 255, 255, 255],
            ]
          : [
              [0, 0, 0],
              [255, 255, 255],
            ];
      }
      transparentIndex = transparent ? palette.findIndex((c) => c.length >= 4 && c[3] === 0) : -1;
      if (transparent && transparentIndex < 0) transparent = false;
      encoder = GIFEncoder();
      self.postMessage({ type: 'ready' });
      return;
    }

    if (msg.type === 'frame') {
      if (!encoder) throw new Error('Encoder not initialized');
      const format = transparent ? 'rgba4444' : 'rgb565';
      const indexed = applyPalette(msg.rgba, palette, format);
      encoder.writeFrame(indexed, outWidth, outHeight, {
        palette: msg.index === 0 ? palette : null,
        delay: msg.delay,
        repeat: 0,
        transparent,
        transparentIndex: transparent ? transparentIndex : 0,
        dispose: transparent ? 2 : 1,
      });
      self.postMessage({ type: 'ack', index: msg.index });
      return;
    }

    if (msg.type === 'finish') {
      if (!encoder) throw new Error('Encoder not initialized');
      encoder.finish();
      const bytes = encoder.bytes();
      encoder = null;
      palette = [];
      self.postMessage({ type: 'done', bytes }, { transfer: [bytes.buffer] });
    }
  } catch (error) {
    encoder = null;
    palette = [];
    self.postMessage({
      type: 'error',
      error: error instanceof Error ? error.message : 'GIF encode failed',
    });
  }
};
