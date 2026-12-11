export const MAX_FILE_BYTES = 50 * 1024 * 1024;
export const MAX_SIDE = 8192;

const ACCEPTED = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif', 'image/bmp'];
export const ACCEPT_ATTR = ACCEPTED.join(',');

export type ImportErrorCode = 'unsupported' | 'tooLarge' | 'decodeFailed';

export class ImportError extends Error {
  constructor(readonly code: ImportErrorCode) {
    super(code);
  }
}

export interface DecodedImage {
  bitmap: ImageBitmap;
  width: number;
  height: number;
  downscaled: boolean;
  animated: boolean;
}

/** Scale a size down so that neither side exceeds max. */
export function fitWithin(width: number, height: number, max: number): { width: number; height: number } {
  const ratio = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * ratio)), height: Math.max(1, Math.round(height * ratio)) };
}

export function isAcceptedImage(file: Blob): boolean {
  return ACCEPTED.includes(file.type);
}

export async function decodeImage(file: Blob, maxSide = MAX_SIDE): Promise<DecodedImage> {
  if (!isAcceptedImage(file)) throw new ImportError('unsupported');
  if (file.size > MAX_FILE_BYTES) throw new ImportError('tooLarge');
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new ImportError('decodeFailed');
  }
  const target = fitWithin(bitmap.width, bitmap.height, maxSide);
  const downscaled = target.width !== bitmap.width || target.height !== bitmap.height;
  if (downscaled) {
    const resized = await createImageBitmap(bitmap, {
      resizeWidth: target.width,
      resizeHeight: target.height,
      resizeQuality: 'high',
    });
    bitmap.close();
    bitmap = resized;
  }
  return { bitmap, width: bitmap.width, height: bitmap.height, downscaled, animated: file.type === 'image/gif' };
}

/** First image file in a clipboard or drag payload, if any. */
export function imageFileFrom(data: DataTransfer | null): File | null {
  if (!data) return null;
  for (const file of Array.from(data.files)) if (file.type.startsWith('image/')) return file;
  for (const item of Array.from(data.items ?? [])) {
    if (item.kind === 'file' && item.type.startsWith('image/')) return item.getAsFile();
  }
  return null;
}

export function hasFiles(data: DataTransfer | null): boolean {
  return !!data && Array.from(data.types).includes('Files');
}
