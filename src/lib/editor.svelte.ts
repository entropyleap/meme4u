import { ensureFonts } from './fonts';
import type { DecodedGifFrame } from './gif/pipeline';
import { planGifBudget, type GifBudgetPlan, type GifHeaderInfo } from './gif/types';
import { i18n, t, type MessageKey } from './i18n.svelte';
import { decodeImage, ImportError, MAX_FILE_BYTES } from './io/import';
import { History } from './model/history';
import type { FontId, ImageLayer, Layer, MemeDoc, Padding, TextLayer } from './model/types';
import { docSize } from './render/geometry';
import { measureLayer, measureTextUnit } from './render/render';
import { notify } from './toast.svelte';

export interface PendingGifBudget {
  file: Blob;
  info: GifHeaderInfo;
  plan: GifBudgetPlan;
  mode: 'open' | 'replace';
}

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

const prefersReducedMotion = () =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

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

  /** Animated GIF playback state (empty when editing a static image). */
  gifFrames = $state.raw<DecodedGifFrame[]>([]);
  gifHasTransparency = $state(false);
  frameIndex = $state(0);
  playing = $state(false);
  pendingGifBudget = $state<PendingGifBudget | null>(null);

  isAnimated = $derived(this.gifFrames.length > 1);
  gifTotalMs = $derived(this.gifFrames.reduce((sum, f) => sum + f.delay, 0));
  selected: Layer | null = $derived(this.doc?.layers.find((layer) => layer.id === this.selectedId) ?? null);
  hasEdits = $derived(
    Boolean(this.doc && (this.doc.layers.length > 0 || this.doc.padding.top > 0 || this.doc.padding.bottom > 0)),
  );

  #assets = new Map<string, Asset>();
  #gifAssetId: string | null = null;
  #history = new History<HistoryEntry>();
  #gestureBefore: HistoryEntry | null = null;
  #gestureChanged = false;
  #aiLayerIds: string[] = [];
  #aiAddedTopPad = false;

  image = (assetId: string, frame = this.frameIndex): ImageBitmap | undefined => {
    if (this.#gifAssetId && assetId === this.#gifAssetId && this.gifFrames.length > 0) {
      return this.gifFrames[Math.min(Math.max(0, frame), this.gifFrames.length - 1)]?.bitmap;
    }
    return this.#assets.get(assetId)?.bitmap;
  };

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

  #clearGif(): void {
    for (const frame of this.gifFrames) frame.bitmap.close();
    this.gifFrames = [];
    this.gifHasTransparency = false;
    this.frameIndex = 0;
    this.playing = false;
    this.#gifAssetId = null;
  }

  #start(doc: MemeDoc, keepGif = false): void {
    const keep = new Set(doc.background.kind === 'image' ? [doc.background.assetId] : []);
    for (const [id, asset] of this.#assets) {
      if (!keep.has(id)) {
        asset.bitmap.close();
        this.#assets.delete(id);
      }
    }
    if (!keepGif) this.#clearGif();
    this.#aiLayerIds = [];
    this.#aiAddedTopPad = false;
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

  async #openGif(
    file: Blob,
    mode: 'open' | 'replace',
    override?: { targetWidth: number; targetHeight: number; stride: number },
  ): Promise<boolean> {
    if (file.size > MAX_FILE_BYTES) {
      notify('error.tooLarge', undefined, 'error');
      return true;
    }
    this.busy = true;
    try {
      const { decodeGif, inspectGif } = await import('./gif/pipeline');
      let opts = override;
      if (!opts) {
        const info = await inspectGif(file);
        if (info.frameCount <= 1) return false;
        const plan = planGifBudget(info.width, info.height, info.frameCount);
        if (plan.exceeds) {
          this.pendingGifBudget = { file, info, plan, mode };
          return true;
        }
        opts = { targetWidth: plan.targetWidth, targetHeight: plan.targetHeight, stride: plan.frameStride };
      }
      const decoded = await decodeGif(file, opts);
      if (decoded.frames.length <= 1) {
        for (const f of decoded.frames) f.bitmap.close();
        return false;
      }
      this.#clearGif();
      const assetId = uid();
      this.#gifAssetId = assetId;
      this.gifFrames = decoded.frames;
      this.gifHasTransparency = decoded.hasTransparency;
      this.frameIndex = 0;
      this.playing = !prefersReducedMotion();
      this.assetsVersion++;
      if (mode === 'replace' && this.doc) {
        this.change((doc) => {
          doc.background = { kind: 'image', assetId, width: decoded.width, height: decoded.height };
        });
      } else {
        this.#start(
          {
            background: { kind: 'image', assetId, width: decoded.width, height: decoded.height },
            padding: { top: 0, bottom: 0, color: '#ffffff' },
            layers: [],
          },
          true,
        );
      }
      return true;
    } catch {
      notify('gif.decodeFailed', undefined, 'error');
      return true;
    } finally {
      this.busy = false;
    }
  }

  async confirmPendingGif(): Promise<void> {
    const pending = this.pendingGifBudget;
    this.pendingGifBudget = null;
    if (!pending) return;
    await this.#openGif(pending.file, pending.mode, {
      targetWidth: pending.plan.targetWidth,
      targetHeight: pending.plan.targetHeight,
      stride: pending.plan.frameStride,
    });
  }

  cancelPendingGif(): void {
    this.pendingGifBudget = null;
  }

  setFrame(index: number): void {
    if (this.gifFrames.length === 0) return;
    this.frameIndex = ((Math.round(index) % this.gifFrames.length) + this.gifFrames.length) % this.gifFrames.length;
  }

  togglePlay(): void {
    if (!this.isAnimated) return;
    this.playing = !this.playing;
  }

  async open(file: Blob): Promise<void> {
    if (file.type === 'image/gif') {
      const handled = await this.#openGif(file, 'open');
      if (handled) return;
    }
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
    this.#clearGif();
    this.#aiLayerIds = [];
    this.#aiAddedTopPad = false;
    this.pendingGifBudget = null;
    this.doc = null;
    this.selectedId = null;
    this.dirty = false;
    this.#history.clear();
    this.#syncHistory();
  }

  /** Clear all layers and padding bars on the current image as one undoable step. */
  clearEdits(): void {
    if (!this.doc || !this.hasEdits) return;
    this.change((doc) => {
      doc.layers = [];
      doc.padding.top = 0;
      doc.padding.bottom = 0;
    });
    this.#aiLayerIds = [];
    this.#aiAddedTopPad = false;
    this.selectedId = null;
  }

  async replaceBackground(file: Blob): Promise<void> {
    if (file.type === 'image/gif') {
      const handled = await this.#openGif(file, 'replace');
      if (handled) return;
    }
    const decoded = await this.#decode(file);
    if (!decoded || !this.doc) return;
    this.#clearGif();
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
      const { emojiLabel, loadEmojiBitmap } = await import('./stickers/emoji');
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

  async applyAiCaption(suggestion: { layout: 'top-bottom' | 'top-caption'; top: string; bottom: string }): Promise<void> {
    if (!this.doc) return;
    const isZh = /[^\x00-\x7f]/.test(`${suggestion.top}${suggestion.bottom}`);
    const font: FontId = suggestion.layout === 'top-caption' ? 'noto-black' : isZh ? 'noto-black' : 'anton';
    const uppercase = suggestion.layout === 'top-bottom' && font === 'anton';

    await ensureFonts([
      { font, text: `${suggestion.top} ${suggestion.bottom}`, uppercase },
    ]);
    const doc = this.doc;
    if (!doc) return;

    const { width: w, height: h } = doc.background;
    const prevAiIds = new Set(this.#aiLayerIds);

    if (suggestion.layout === 'top-caption') {
      const text = suggestion.top || suggestion.bottom;
      const bar = doc.padding.top || Math.round(Math.max(h * 0.24, 90));
      const addedPad = doc.padding.top === 0;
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
        d.layers = d.layers.filter((l) => !prevAiIds.has(l.id));
        if (d.padding.top === 0) this.#applyPadding(d, { top: bar, color: '#ffffff' });
        d.layers.push(layer);
      });
      this.#aiLayerIds = [layer.id];
      if (addedPad) this.#aiAddedTopPad = true;
      this.selectedId = layer.id;
      this.flash(layer.id);
      return;
    }

    // Classic top + bottom meme captions
    const collapseTopPad = this.#aiAddedTopPad && doc.padding.top > 0;
    const padTop = collapseTopPad ? 0 : doc.padding.top;
    const parts = [suggestion.top, suggestion.bottom].filter((s) => s.trim().length > 0);
    if (!parts.length) return;

    const make = (text: string) =>
      textLayer({
        x: w / 2,
        y: 0,
        width: Math.round(w * 0.92),
        fontSize: Math.round(w * 0.11),
        text,
        font,
        uppercase,
      });
    const layers = parts.map(make);
    const size = Math.min(...layers.map((layer) => fitFontSize(layer, Math.min(w * 0.11, h * 0.15))));
    const inset = size * 0.65 + h * 0.03;
    layers.forEach((layer, i) => {
      layer.fontSize = size;
      layer.strokeWidth = Math.max(1, Math.round(size * 0.08));
      layer.y = i === 0 ? padTop + inset : padTop + h - inset;
    });

    this.change((d) => {
      d.layers = d.layers.filter((l) => !prevAiIds.has(l.id));
      if (collapseTopPad) this.#applyPadding(d, { top: 0 });
      d.layers.push(...layers);
    });
    this.#aiLayerIds = layers.map((l) => l.id);
    this.#aiAddedTopPad = false;
    this.selectedId = layers[0]?.id ?? null;
    for (const layer of layers) this.flash(layer.id);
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
