import { createStore, del, entries, set } from 'idb-keyval';
import { decodeImage } from '../io/import';

export const STICKER_MAX_SIDE = 1024;
export const MAX_STICKER_COUNT = 60;
export const MAX_STICKER_BYTES = 5 * 1024 * 1024;
export const MAX_STICKER_TOTAL_BYTES = 60 * 1024 * 1024;

export type StickerErrorCode = 'countLimit' | 'sizeLimit' | 'totalLimit' | 'storageFailed';

export class StickerError extends Error {
  constructor(readonly code: StickerErrorCode) {
    super(code);
  }
}

export interface StickerRecord {
  id: string;
  name: string;
  width: number;
  height: number;
  size: number;
  createdAt: number;
  blob: Blob;
}

const store = typeof indexedDB !== 'undefined' ? createStore('meme4u-stickers', 'stickers') : null;

export function checkStickerLimits(
  existing: readonly Pick<StickerRecord, 'size'>[],
  nextSize: number,
): StickerErrorCode | null {
  if (existing.length >= MAX_STICKER_COUNT) return 'countLimit';
  if (nextSize > MAX_STICKER_BYTES) return 'sizeLimit';
  const total = existing.reduce((sum, item) => sum + item.size, 0);
  if (total + nextSize > MAX_STICKER_TOTAL_BYTES) return 'totalLimit';
  return null;
}

/**
 * Decode a raster image (rejecting SVG), fix EXIF orientation, scale to <= 1024px,
 * and re-encode as PNG to preserve transparency while stripping EXIF/GPS metadata.
 */
async function reencodeSticker(file: Blob): Promise<{ blob: Blob; width: number; height: number }> {
  const decoded = await decodeImage(file, STICKER_MAX_SIDE);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = decoded.width;
    canvas.height = decoded.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new StickerError('storageFailed');
    ctx.drawImage(decoded.bitmap, 0, 0);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    canvas.width = canvas.height = 0;
    if (!blob) throw new StickerError('storageFailed');
    return { blob, width: decoded.width, height: decoded.height };
  } finally {
    decoded.bitmap.close();
  }
}

export async function listStickers(): Promise<StickerRecord[]> {
  if (!store) return [];
  try {
    const rows = await entries<string, StickerRecord>(store);
    return rows.map(([, record]) => record).sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [];
  }
}

export async function saveSticker(file: File | Blob, name?: string): Promise<StickerRecord> {
  if (!store) throw new StickerError('storageFailed');
  const existing = await listStickers();
  if (existing.length >= MAX_STICKER_COUNT) throw new StickerError('countLimit');
  const encoded = await reencodeSticker(file);
  const limitError = checkStickerLimits(existing, encoded.blob.size);
  if (limitError) throw new StickerError(limitError);

  const id = `stk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const rawName = name ?? (file instanceof File ? file.name.replace(/\.[^.]+$/, '') : 'sticker');
  const record: StickerRecord = {
    id,
    name: rawName.trim().slice(0, 60) || 'sticker',
    width: encoded.width,
    height: encoded.height,
    size: encoded.blob.size,
    createdAt: Date.now(),
    blob: encoded.blob,
  };
  try {
    await set(id, record, store);
  } catch {
    throw new StickerError('storageFailed');
  }
  return record;
}

export async function deleteSticker(id: string): Promise<void> {
  if (!store) return;
  try {
    await del(id, store);
  } catch {
    throw new StickerError('storageFailed');
  }
}
