import { displayText, fontString } from '../fonts';
import type { ImageLayer, MemeDoc, Size, TextLayer } from '../model/types';
import { docSize } from './geometry';
import { wrapText } from './wrap';

export interface TextLayout {
  lines: string[];
  lineHeight: number;
  width: number;
  height: number;
}

export interface LayerEffect {
  scale: number;
  opacity: number;
  shadow: number;
}

export interface RenderOptions {
  image: (assetId: string) => CanvasImageSource | undefined;
  /** Output pixels per document pixel. */
  scale?: number;
  effects?: ReadonlyMap<string, LayerEffect>;
  /** Paint an opaque white base first (JPEG has no alpha). */
  opaque?: boolean;
}

export function layoutText(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, layer: TextLayer): TextLayout {
  ctx.font = fontString(layer.font, layer.fontSize);
  const lines = wrapText(displayText(layer), layer.width, (text) => ctx.measureText(text).width);
  const lineHeight = layer.fontSize * layer.lineHeight;
  return { lines, lineHeight, width: layer.width, height: Math.max(lineHeight, lines.length * lineHeight) };
}

let measureCtx: CanvasRenderingContext2D | null = null;

/** Layer box size in document pixels, measured with the same text layout the renderer uses. */
export function measureLayer(layer: TextLayer | ImageLayer): Size {
  if (layer.type === 'image') return { width: layer.width, height: layer.height };
  measureCtx ??= document.createElement('canvas').getContext('2d');
  if (!measureCtx) return { width: layer.width, height: layer.fontSize * layer.lineHeight };
  const { width, height } = layoutText(measureCtx, layer);
  return { width, height };
}

/** Measure the single-line width of the text at a 1px font size. */
export function measureTextUnit(layer: TextLayer): number {
  measureCtx ??= document.createElement('canvas').getContext('2d');
  if (!measureCtx) return displayText(layer).length * 0.6;
  measureCtx.font = fontString(layer.font, 100);
  const widest = Math.max(...displayText(layer).split('\n').map((line) => measureCtx!.measureText(line).width));
  return widest / 100;
}

function drawText(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, layer: TextLayer): void {
  const layout = layoutText(ctx, layer);
  ctx.textAlign = layer.align;
  ctx.textBaseline = 'middle';
  const x = layer.align === 'left' ? -layer.width / 2 : layer.align === 'right' ? layer.width / 2 : 0;
  const top = -layout.height / 2;
  const ys = layout.lines.map((_, i) => top + layout.lineHeight * (i + 0.5));
  if (layer.strokeWidth > 0) {
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;
    ctx.lineWidth = layer.strokeWidth * 2;
    ctx.strokeStyle = layer.stroke;
    layout.lines.forEach((line, i) => ctx.strokeText(line, x, ys[i]!));
    ctx.shadowColor = 'transparent';
  }
  ctx.fillStyle = layer.fill;
  layout.lines.forEach((line, i) => ctx.fillText(line, x, ys[i]!));
}

export function drawScene(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  doc: MemeDoc,
  options: RenderOptions,
): void {
  const { width, height } = docSize(doc);
  const scale = options.scale ?? 1;
  ctx.save();
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  if (options.opaque) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
  }
  const { background, padding } = doc;
  if (padding.top > 0 || padding.bottom > 0) {
    ctx.fillStyle = padding.color;
    ctx.fillRect(0, 0, width, padding.top);
    ctx.fillRect(0, padding.top + background.height, width, padding.bottom);
  }
  if (background.kind === 'blank') {
    ctx.fillStyle = background.color;
    ctx.fillRect(0, padding.top, background.width, background.height);
  } else {
    const image = options.image(background.assetId);
    if (image) ctx.drawImage(image, 0, padding.top, background.width, background.height);
  }

  for (const layer of doc.layers) {
    if (layer.hidden) continue;
    const effect = options.effects?.get(layer.id);
    ctx.save();
    ctx.translate(layer.x, layer.y);
    ctx.rotate((layer.rotation * Math.PI) / 180);
    if (effect) {
      ctx.scale(effect.scale, effect.scale);
      ctx.globalAlpha = effect.opacity;
      if (effect.shadow > 0) {
        const size = layer.type === 'image' ? Math.max(layer.width, layer.height) : layer.fontSize * 2;
        ctx.shadowColor = `rgba(0, 0, 0, ${0.3 * effect.shadow})`;
        ctx.shadowBlur = size * 0.12 * effect.shadow * scale;
        ctx.shadowOffsetY = size * 0.06 * effect.shadow * scale;
      }
    }
    if (layer.type === 'text') {
      drawText(ctx, layer);
    } else {
      const image = options.image(layer.assetId);
      if (image) ctx.drawImage(image, -layer.width / 2, -layer.height / 2, layer.width, layer.height);
    }
    ctx.restore();
  }
  ctx.restore();
}
