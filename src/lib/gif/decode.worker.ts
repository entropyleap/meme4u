import { decompressFrames, parseGIF } from 'gifuct-js';
import { compositeFrames, type GifHeaderInfo } from './types';

type DecodeRequest =
  | { id: number; type: 'inspect'; buffer: ArrayBuffer }
  | { id: number; type: 'decode'; buffer: ArrayBuffer; stride: number };

self.onmessage = (event: MessageEvent<DecodeRequest>) => {
  const req = event.data;
  try {
    if (req.type === 'inspect') {
      const parsed = parseGIF(req.buffer);
      const width = parsed.lsd.width;
      const height = parsed.lsd.height;
      const frameCount = parsed.frames.filter((f) => 'image' in f).length;
      const info: GifHeaderInfo = {
        width,
        height,
        frameCount,
        estimatedBytes: width * height * 4 * frameCount,
      };
      self.postMessage({ id: req.id, ok: true, info });
      return;
    }

    const parsed = parseGIF(req.buffer);
    const width = parsed.lsd.width;
    const height = parsed.lsd.height;
    const raw = decompressFrames(parsed, true);
    const composed = compositeFrames(width, height, raw, req.stride);
    const transfers = composed.frames.map((f) => f.rgba.buffer);
    self.postMessage(
      {
        id: req.id,
        ok: true,
        width: composed.width,
        height: composed.height,
        hasTransparency: composed.hasTransparency,
        frames: composed.frames.map((f) => ({ rgba: f.rgba, delay: f.delay })),
      },
      { transfer: transfers },
    );
  } catch (error) {
    self.postMessage({
      id: req.id,
      ok: false,
      error: error instanceof Error ? error.message : 'decode failed',
    });
  }
};
