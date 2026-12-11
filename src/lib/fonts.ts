import type { FontId, TextLayer } from './model/types';

export interface FontInfo {
  family: string;
  weight: number;
  label: { en: string; zh: string };
}

export const FONTS: Record<FontId, FontInfo> = {
  anton: { family: 'Anton', weight: 400, label: { en: 'Anton (classic meme)', zh: 'Anton（经典 meme）' } },
  'noto-black': { family: 'Noto Sans SC', weight: 900, label: { en: 'Noto Sans SC Black', zh: '思源黑体 粗' } },
  zcool: { family: 'ZCOOL KuaiLe', weight: 400, label: { en: 'ZCOOL KuaiLe', zh: '站酷快乐体' } },
};

export const FONT_IDS = Object.keys(FONTS) as FontId[];

/** CJK fallback keeps Chinese glyphs on a bundled face instead of the system font. */
export function fontString(font: FontId, size: number): string {
  const info = FONTS[font];
  return `${info.weight} ${size}px "${info.family}", "Noto Sans SC", sans-serif`;
}

export function displayText(layer: Pick<TextLayer, 'text' | 'uppercase'>): string {
  return layer.uppercase ? layer.text.toLocaleUpperCase() : layer.text;
}

const NON_ASCII = /[^\x00-\x7f]/;

/**
 * Load the font slices needed for the given text. Passing the text matters: unicode-range
 * slices for Chinese only download when the browser knows which characters are needed.
 */
export async function ensureFonts(items: Iterable<Pick<TextLayer, 'font' | 'text' | 'uppercase'>>): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return;
  const loads: Promise<unknown>[] = [];
  for (const item of items) {
    const text = displayText(item) || ' ';
    loads.push(document.fonts.load(fontString(item.font, 32), text).catch(() => []));
    // Anton only covers Latin at weight 400; explicitly pull Noto Sans SC 900 slices for CJK glyphs.
    if (item.font !== 'noto-black' && NON_ASCII.test(text)) {
      loads.push(document.fonts.load(fontString('noto-black', 32), text).catch(() => []));
    }
  }
  await Promise.all(loads);
}
