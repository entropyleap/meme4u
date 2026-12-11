import { ensureFonts } from './fonts';
import { i18n, t, type MessageKey } from './i18n.svelte';
import { decodeImage, ImportError } from './io/import';
import { History } from './model/history';
import type { FontId, ImageLayer, Layer, MemeDoc, Padding, TextLayer } from './model/types';
import { measureLayer, measureTextUnit } from './render/render';
import { docSize } from './render/geometry';
import { emojiLabel, loadEmojiBitmap } from './stickers/emoji';
import { notify } from './toast.svelte';

interface Asset {
  bitmap: ImageBitmap;
  width: number;
  height: number;
}

export const BLANK_SIZE = 1080;
const STICKER_MAX_SIDE = 2048;
const FLASH_MS = 300;

let counter = 0;
const uid = () => `${Date.now().toString(36)}${(counter++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

function defaultFont(): FontId {
  return i18n.locale === 'zh' ? 'noto-black' : 'anton';
}

function textLayer(fields: Partial<TextLayer> & Pick<TextLayer, 'x' | 'y' | 'width' | 'fontSize' | 'text'>): TextLayer {
  const font = fields.font ?? defaultFont();
  return {
    id: uid(),
    type: 'text',
    rotation: 0,
    hidden: false,
    locked: false,
    font,
    lineHeight: 1.15,
    align: 'center',
    uppercase: font === 'anton',
    fill: '#ffffff',
    stroke: '#000000',
    strokeWidth: Math.max(1, Math.round(fields.fontSize * 0.08)),
    ...fields,
  };
}

/** Largest font size, up to max, at which the text fits its box on one line. */
function fitFontSize(layer: TextLayer, max: number): number {
  const unit = measureTextUnit(layer);
  if (!(unit > 0)) return Math.round(max);
  return Math.max(12, Math.round(Math.min(max, (layer.width / unit) * 0.98)));
}

function importErrorKey(error: unknown): MessageKey {
  if (error instanceof ImportError) {
    if (error.code === 'unsupported') return 'error.unsupported';
    if (error.code === 'tooLarge') return 'error.tooLarge';
  }
  return 'error.decodeFailed';
}

interface HistoryEntry {
  doc: MemeDoc;
  selectedId: string | null;
}

class Editor {
  doc = $state<MemeDoc | null>(null);
  selectedId = $state<string | null>(null);
  dirty = $state(false);
  canUndo = $state(false);
  canRedo = $state(false);
  busy = $state(false);
  /** Bumped when an asset finishes decoding, so the canvas redraws. */
  assetsVersion = $state(0);
  /** Bumped to ask the inspector to focus the text field. */
  focusTextRequest = $state(0);
  /** Layer id → start time of its "just placed" animation. */
  readonly flashes = new Map<string, number>();
  flashVersion = $state(0);

  selected: Layer | null = $derived(this.doc?.layers.find((layer) => layer.id === this.selectedId) ?? null);

  #assets = new Map<string, Asset>();
  #history = new History<HistoryEntry>();
  #gestureBefore: HistoryEntry | null = null;
  #gestureChanged = false;

  image = (assetId: string): ImageBitmap | undefined => this.#assets.get(assetId)?.bitmap;

  snapshot(): MemeDoc {
    return $state.snapshot(this.doc) as MemeDoc;
  }

  #entry(): HistoryEntry {
    return { doc: this.snapshot(), selectedId: this.selectedId };
  }

  #syncHistory(): void {
    this.canUndo = this.#history.canUndo;
    this.canRedo = this.#history.canRedo;
  }

  /** Apply a change as one undo step. Changes sharing a key in quick succession merge. */
  change(mutate: (doc: MemeDoc) => void, key?: string): void {
    if (!this.doc) return;
    if (this.#gestureBefore) this.#gestureChanged = true;
    else this.#history.checkpoint(this.#entry(), key);
    mutate(this.doc);
    this.dirty = true;
    this.#syncHistory();
  }

  /** Group every change until endGesture() into a single undo step (drags, resizes). */
  beginGesture(): void {
    if (!this.doc) return;
    this.#gestureBefore = this.#entry();
    this.#gestureChanged = false;
  }

  endGesture(): void {
    if (this.#gestureBefore && this.#gestureChanged) this.#history.checkpoint(this.#gestureBefore);
    this.#gestureBefore = null;
    this.#syncHistory();
  }

  undo(): void {
    if (!this.doc) return;
    const previous = this.#history.undo(this.#entry());
    if (previous) this.#restore(previous);
  }

  redo(): void {
    if (!this.doc) return;
    const next = this.#history.redo(this.#entry());
    if (next) this.#restore(next);
  }

  #restore(entry: HistoryEntry): void {
    this.doc = entry.doc;
    this.selectedId = entry.selectedId && entry.doc.layers.some((layer) => layer.id === entry.selectedId) ? entry.selectedId : null;
    this.dirty = true;
    this.#syncHistory();
  }

  #addAsset(bitmap: ImageBitmap): string {
    const id = uid();
    this.#assets.set(id, { bitmap, width: bitmap.width, height: bitmap.height });
    this.assetsVersion++;
    return id;
  }

  #start(doc: MemeDoc): void {
    const keep = new Set(doc.background.kind === 'image' ? [doc.background.assetId] : []);
    for (const [id, asset] of this.#assets) {
      if (!keep.has(id)) {
        asset.bitmap.close();
        this.#assets.delete(id);
      }
    }
    this.doc = doc;
    this.selectedId = null;
    this.dirty = false;
    this.#history.clear();
    this.#syncHistory();
  }

  async #decode(file: Blob, maxSide?: number) {
    this.busy = true;
    try {
      const decoded = await decodeImage(file, maxSide);
      if (decoded.animated) notify('notice.gifStatic');
      if (decoded.downscaled && maxSide === undefined) {
        notify('notice.downscaled', { width: decoded.width, height: decoded.height });
      }
      return decoded;
    } catch (error) {
      notify(importErrorKey(error), undefined, 'error');
      return null;
    } finally {
      this.busy = false;
    }
  }

  async open(file: Blob): Promise<void> {
    const decoded = await this.#decode(file);
    if (!decoded) return;
    const assetId = this.#addAsset(decoded.bitmap);
    this.#start({
      background: { kind: 'image', assetId, width: decoded.width, height: decoded.height },
      padding: { top: 0, bottom: 0, color: '#ffffff' },
      layers: [],
    });
  }

  newBlank(): void {
    this.#start({
      background: { kind: 'blank', color: '#ffffff', width: BLANK_SIZE, height: BLANK_SIZE },
      padding: { top: 0, bottom: 0, color: '#ffffff' },
      layers: [],
    });
  }

  reset(): void {
    for (const asset of this.#assets.values()) asset.bitmap.close();
    this.#assets.clear();
    this.doc = null;
    this.selectedId = null;
    this.dirty = false;
    this.#history.clear();
    this.#syncHistory();
  }

  async replaceBackground(file: Blob): Promise<void> {
    const decoded = await this.#decode(file);
    if (!decoded || !this.doc) return;
    const assetId = this.#addAsset(decoded.bitmap);
    this.change((doc) => {
      doc.background = { kind: 'image', assetId, width: decoded.width, height: decoded.height };
    });
  }

  #insertImageBitmap(bitmap: ImageBitmap, width: number, height: number, scaleFactor = 0.5, label?: string): void {
    if (!this.doc) {
      bitmap.close();
      return;
    }
    const assetId = this.#addAsset(bitmap);
    const { width: w, height: h } = this.doc.background;
    const fit = Math.min(1, (Math.min(w, h) * scaleFactor) / Math.max(width, height));
    const layer: ImageLayer = {
      id: uid(),
      type: 'image',
      assetId,
      x: w / 2,
      y: this.doc.padding.top + h / 2,
      width: Math.max(8, Math.round(width * fit)),
      height: Math.max(8, Math.round(height * fit)),
      rotation: 0,
      hidden: false,
      locked: false,
      ...(label ? { label } : {}),
    };
    this.#insert([layer]);
  }

  async addImageFile(file: Blob, label?: string): Promise<void> {
    const decoded = await this.#decode(file, STICKER_MAX_SIDE);
    if (!decoded || !this.doc) return;
    const name = label ?? (file instanceof File ? file.name.replace(/\.[^.]+$/, '') : undefined);
    this.#insertImageBitmap(decoded.bitmap, decoded.width, decoded.height, 0.5, name);
  }

  async addEmoji(id: string): Promise<void> {
    if (!this.doc) return;
    try {
      const bitmap = await loadEmojiBitmap(id, 512);
      if (!this.doc) {
        bitmap.close();
        return;
      }
      this.#insertImageBitmap(bitmap, bitmap.width, bitmap.height, 0.28, emojiLabel(id));
    } catch {
      notify('emoji.failed', undefined, 'error');
    }
  }

  #insert(layers: Layer[], select = layers[0]): void {
    this.change((doc) => {
      doc.layers.push(...layers);
    });
    this.selectedId = select?.id ?? null;
    for (const layer of layers) this.flash(layer.id);
  }

  async addText(): Promise<void> {
    if (!this.doc) return;
    const text = t('defaults.text');
    await ensureFonts([{ font: defaultFont(), text, uppercase: defaultFont() === 'anton' }]);
    const doc = this.doc;
    if (!doc) return;
    const { width: w, height: h } = doc.background;
    const layer = textLayer({ x: w / 2, y: doc.padding.top + h / 2, width: Math.round(w * 0.8), fontSize: Math.round(w * 0.1), text });
    layer.fontSize = fitFontSize(layer, w * 0.1);
    layer.strokeWidth = Math.max(1, Math.round(layer.fontSize * 0.08));
    this.#insert([layer]);
  }

  async addMemeCaptions(): Promise<void> {
    if (!this.doc) return;
    const top = t('defaults.top');
    const bottom = t('defaults.bottom');
    const font = defaultFont();
    await ensureFonts([{ font, text: top + bottom, uppercase: font === 'anton' }]);
    const doc = this.doc;
    if (!doc) return;
    const { width: w, height: h } = doc.background;
    const make = (text: string) => textLayer({ x: w / 2, y: 0, width: Math.round(w * 0.92), fontSize: Math.round(w * 0.12), text });
    const layers = [make(top), make(bottom)];
    const size = Math.min(...layers.map((layer) => fitFontSize(layer, Math.min(w * 0.12, h * 0.16))));
    const inset = size * 0.6 + h * 0.03;
    layers.forEach((layer, i) => {
      layer.fontSize = size;
      layer.strokeWidth = Math.max(1, Math.round(size * 0.08));
      layer.y = i === 0 ? doc.padding.top + inset : doc.padding.top + h - inset;
    });
    this.#insert(layers);
  }

  async addTopCaption(): Promise<void> {
    if (!this.doc) return;
    const text = t('defaults.caption');
    await ensureFonts([{ font: 'noto-black', text, uppercase: false }]);
    const doc = this.doc;
    if (!doc) return;
    const { width: w, height: h } = doc.background;
    const bar = doc.padding.top || Math.round(Math.max(h * 0.25, 80));
    const layer = textLayer({
      x: w / 2,
      y: bar / 2,
      width: Math.round(w * 0.9),
      fontSize: Math.round(bar * 0.34),
      text,
      font: 'noto-black',
      uppercase: false,
      fill: '#000000',
      strokeWidth: 0,
    });
    layer.fontSize = fitFontSize(layer, bar * 0.34);
    this.change((d) => {
      if (d.padding.top === 0) this.#applyPadding(d, { top: bar, color: '#ffffff' });
      d.layers.push(layer);
    });
    this.selectedId = layer.id;
    this.flash(layer.id);
  }

  #applyPadding(doc: MemeDoc, patch: Partial<Padding>): void {
    const delta = (patch.top ?? doc.padding.top) - doc.padding.top;
    if (delta) for (const layer of doc.layers) layer.y += delta;
    Object.assign(doc.padding, patch);
  }

  setPadding(patch: Partial<Padding>, key = 'padding'): void {
    this.change((doc) => this.#applyPadding(doc, patch), key);
  }

  updateLayer<T extends Layer>(id: string, patch: Partial<T>, key?: string): void {
    this.change((doc) => {
      const layer = doc.layers.find((item) => item.id === id);
      if (!layer) return;
      const affectsTextHeight =
        !this.#gestureBefore &&
        layer.type === 'text' &&
        ('text' in patch || 'fontSize' in patch || 'width' in patch || 'lineHeight' in patch || 'font' in patch || 'uppercase' in patch) &&
        !('y' in patch);
      const beforeH = affectsTextHeight && layer.type === 'text' ? measureLayer(layer).height : 0;
      const beforeTop = layer.y - beforeH / 2;
      const beforeBottom = layer.y + beforeH / 2;
      Object.assign(layer, patch);
      if (affectsTextHeight && layer.type === 'text') {
        const afterH = measureLayer(layer).height;
        if (afterH > beforeH) {
          const { height: totalH } = docSize(doc);
          const afterTop = layer.y - afterH / 2;
          const afterBottom = layer.y + afterH / 2;
          if (beforeTop >= -2 && afterTop < 0) {
            const targetTop = Math.max(8, beforeTop);
            layer.y = Math.round((targetTop + afterH / 2) * 10) / 10;
          } else if (beforeBottom <= totalH + 2 && afterBottom > totalH) {
            const targetBottom = Math.min(totalH - 8, beforeBottom);
            layer.y = Math.round((targetBottom - afterH / 2) * 10) / 10;
          }
        }
      }
    }, key ?? `layer:${id}:${Object.keys(patch).join(',')}`);
  }

  remove(id = this.selectedId): void {
    if (!id) return;
    this.change((doc) => {
      doc.layers = doc.layers.filter((layer) => layer.id !== id);
    });
    if (this.selectedId === id) this.selectedId = null;
  }

  duplicate(id = this.selectedId): void {
    const source = this.doc?.layers.find((layer) => layer.id === id);
    if (!source) return;
    const offset = Math.round((this.doc?.background.width ?? 1000) * 0.03);
    const copy = { ...$state.snapshot(source), id: uid(), x: source.x + offset, y: source.y + offset, locked: false };
    this.change((doc) => {
      doc.layers.splice(doc.layers.findIndex((layer) => layer.id === id) + 1, 0, copy);
    });
    this.selectedId = copy.id;
    this.flash(copy.id);
  }

  /** Move a layer one step up (+1) or down (-1) the stack. */
  reorder(id: string, direction: 1 | -1): void {
    const layers = this.doc?.layers;
    if (!layers) return;
    const from = layers.findIndex((layer) => layer.id === id);
    const to = from + direction;
    if (from < 0 || to < 0 || to >= layers.length) return;
    this.change((doc) => {
      const [layer] = doc.layers.splice(from, 1);
      if (layer) doc.layers.splice(to, 0, layer);
    });
  }

  nudge(dx: number, dy: number): void {
    const layer = this.selected;
    if (!layer || layer.locked) return;
    this.updateLayer(layer.id, { x: layer.x + dx, y: layer.y + dy }, `nudge:${layer.id}`);
  }

  select(id: string | null): void {
    this.selectedId = id;
  }

  requestTextFocus(id: string): void {
    this.selectedId = id;
    this.focusTextRequest++;
  }

  flash(id: string): void {
    this.flashes.set(id, performance.now());
    this.flashVersion++;
  }

  /** Current "just placed" animation progress per layer, from 0 to 1. */
  flashProgress(now: number): Map<string, number> {
    const progress = new Map<string, number>();
    for (const [id, start] of this.flashes) {
      const p = (now - start) / FLASH_MS;
      if (p >= 1) this.flashes.delete(id);
      else progress.set(id, Math.max(0, p));
    }
    return progress;
  }

  markExported(): void {
    this.dirty = false;
  }
}

export const editor = new Editor();
