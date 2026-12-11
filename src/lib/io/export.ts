import type { MemeDoc } from '../model/types';
import { docSize } from '../render/geometry';
import { drawScene } from '../render/render';

export type ExportFormat = 'png' | 'jpeg' | 'gif';

const pad = (n: number) => String(n).padStart(2, '0');

export function exportFileName(format: ExportFormat, date = new Date()): string {
  const stamp = `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
  const ext = format === 'png' ? 'png' : format === 'gif' ? 'gif' : 'jpg';
  return `meme4u-${stamp}.${ext}`;
}

export async function renderToBlob(
  doc: MemeDoc,
  image: (assetId: string) => CanvasImageSource | undefined,
  format: ExportFormat,
  quality = 0.92,
): Promise<Blob> {
  const { width, height } = docSize(doc);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas');
  drawScene(ctx, doc, { image, opaque: format === 'jpeg' });
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, format === 'png' ? 'image/png' : 'image/jpeg', quality),
  );
  canvas.width = canvas.height = 0;
  if (!blob) throw new Error('encode');
  return blob;
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function canCopyImage(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.isSecureContext &&
    typeof ClipboardItem !== 'undefined' &&
    typeof navigator.clipboard?.write === 'function'
  );
}

export async function copyPng(blob: Blob): Promise<void> {
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
}

export function formatBytes(bytes: number, locale: string): string {
  const units = ['B', 'KB', 'MB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: unit === 0 ? 0 : 1 }).format(value)} ${units[unit]}`;
}
