<script lang="ts">
  import { editor } from '../lib/editor.svelte';
  import { ensureFonts } from '../lib/fonts';
  import { t } from '../lib/i18n.svelte';
  import type { ImageLayer, Layer, TextLayer } from '../lib/model/types';
  import { angleFrom, docSize, hitTest, snap, snapAngle, toLocal, type Point } from '../lib/render/geometry';
  import { drawScene, measureLayer, type LayerEffect } from '../lib/render/render';

  let { dragging }: { dragging: boolean } = $props();

  const MARGIN = 32;
  const SNAP_PX = 6;

  let container: HTMLElement | undefined = $state();
  let canvas: HTMLCanvasElement | undefined = $state();
  let overlay: HTMLDivElement | undefined = $state();
  let box = $state({ width: 0, height: 0 });
  let fontsVersion = $state(0);
  let guides = $state<{ x: number | null; y: number | null }>({ x: null, y: null });

  const size = $derived(editor.doc ? docSize(editor.doc) : { width: 1, height: 1 });
  const view = $derived(
    Math.max(0.01, Math.min((box.width - MARGIN * 2) / size.width, (box.height - MARGIN * 2) / size.height, 2)),
  );
  const display = $derived({ width: Math.round(size.width * view), height: Math.round(size.height * view) });

  const selected = $derived(editor.selected);
  const selectedSize = $derived.by(() => {
    void fontsVersion;
    return selected ? measureLayer(selected) : null;
  });

  const reduceMotion = () =>
    typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  $effect(() => {
    if (!container) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) box = { width: entry.contentRect.width, height: entry.contentRect.height };
    });
    observer.observe(container);
    return () => observer.disconnect();
  });

  $effect(() => {
    const onDone = () => fontsVersion++;
    document.fonts.addEventListener('loadingdone', onDone);
    return () => document.fonts.removeEventListener('loadingdone', onDone);
  });

  $effect(() => {
    const layers = editor.doc?.layers ?? [];
    void ensureFonts(layers.filter((layer): layer is TextLayer => layer.type === 'text'));
  });

  let frame = 0;
  function schedule() {
    if (!frame) frame = requestAnimationFrame(paint);
  }

  const easeOut = (p: number) => 1 - (1 - p) ** 4;

  function paint() {
    frame = 0;
    const doc = editor.doc;
    if (!doc || !canvas) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 3);
    const scale = view * ratio;
    const width = Math.max(1, Math.round(size.width * scale));
    const height = Math.max(1, Math.round(size.height * scale));
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const effects = new Map<string, LayerEffect>();
    const reduced = reduceMotion();
    for (const [id, p] of editor.flashProgress(performance.now())) {
      const e = easeOut(p);
      effects.set(id, reduced ? { scale: 1, opacity: e, shadow: 0 } : { scale: 1 + 0.06 * (1 - e), opacity: 1, shadow: 1 - e });
    }
    const frameIndex = editor.frameIndex;
    drawScene(ctx, $state.snapshot(doc) as typeof doc, { image: (id) => editor.image(id, frameIndex), scale, effects });
    if (effects.size) schedule();
  }

  $effect(() => {
    void $state.snapshot(editor.doc);
    void view;
    void editor.assetsVersion;
    void editor.frameIndex;
    void editor.flashVersion;
    void fontsVersion;
    schedule();
  });

  type Gesture =
    | { kind: 'move'; id: string; from: Point; x: number; y: number }
    | { kind: 'scale'; id: string; center: Point; distance: number; layer: Layer }
    | { kind: 'width'; id: string }
    | { kind: 'rotate'; id: string; center: Point };

  let gesture: Gesture | null = null;

  function toDoc(event: PointerEvent | MouseEvent): Point {
    const rect = overlay!.getBoundingClientRect();
    return { x: (event.clientX - rect.left) / view, y: (event.clientY - rect.top) / view };
  }

  function begin(event: PointerEvent, next: Gesture) {
    event.preventDefault();
    event.stopPropagation();
    gesture = next;
    overlay?.setPointerCapture(event.pointerId);
    editor.beginGesture();
  }

  function startMove(event: PointerEvent, layer: Layer) {
    if (layer.locked) return;
    begin(event, { kind: 'move', id: layer.id, from: toDoc(event), x: layer.x, y: layer.y });
  }

  function onStagePointerDown(event: PointerEvent) {
    if (event.button !== 0 || !editor.doc) return;
    const hit = hitTest(editor.doc.layers, measureLayer, toDoc(event));
    editor.select(hit?.id ?? null);
    if (hit) startMove(event, hit);
  }

  function onSelectionPointerDown(event: PointerEvent) {
    if (event.button !== 0 || !selected) return;
    startMove(event, selected);
  }

  function onHandlePointerDown(event: PointerEvent, kind: 'scale' | 'width' | 'rotate') {
    if (event.button !== 0 || !selected) return;
    const center = { x: selected.x, y: selected.y };
    const point = toDoc(event);
    if (kind === 'scale') {
      begin(event, {
        kind,
        id: selected.id,
        center,
        distance: Math.max(1, Math.hypot(point.x - center.x, point.y - center.y)),
        layer: $state.snapshot(selected) as Layer,
      });
    } else if (kind === 'width') {
      begin(event, { kind, id: selected.id });
    } else {
      begin(event, { kind, id: selected.id, center });
    }
  }

  function onPointerMove(event: PointerEvent) {
    const doc = editor.doc;
    if (!gesture || !doc) return;
    const point = toDoc(event);
    const layer = doc.layers.find((item) => item.id === gesture!.id);
    if (!layer) return;
    if (gesture.kind === 'move') {
      const threshold = SNAP_PX / view;
      const centerY = [size.height / 2, doc.padding.top + doc.background.height / 2];
      const x = snap(gesture.x + point.x - gesture.from.x, [size.width / 2], threshold);
      const y = snap(gesture.y + point.y - gesture.from.y, centerY, threshold);
      guides = { x: x.target, y: y.target };
      editor.updateLayer(layer.id, { x: Math.round(x.value), y: Math.round(y.value) });
    } else if (gesture.kind === 'scale') {
      const k = Math.hypot(point.x - gesture.center.x, point.y - gesture.center.y) / gesture.distance;
      const start = gesture.layer;
      if (start.type === 'text') {
        editor.updateLayer<TextLayer>(layer.id, {
          fontSize: Math.max(6, Math.round(start.fontSize * k)),
          width: Math.max(20, Math.round(start.width * k)),
          strokeWidth: Math.round(start.strokeWidth * k * 10) / 10,
        });
      } else {
        const width = Math.max(8, Math.round(start.width * k));
        editor.updateLayer<ImageLayer>(layer.id, { width, height: Math.max(8, Math.round((start.height * width) / start.width)) });
      }
    } else if (gesture.kind === 'width' && layer.type === 'text') {
      const local = toLocal(point, layer);
      editor.updateLayer<TextLayer>(layer.id, { width: Math.max(layer.fontSize, Math.round(Math.abs(local.x) * 2)) });
    } else if (gesture.kind === 'rotate') {
      const angle = snapAngle(angleFrom(gesture.center, point), event.shiftKey ? 15 : null);
      editor.updateLayer(layer.id, { rotation: Math.round(angle * 10) / 10 });
    }
  }

  function onPointerUp() {
    if (!gesture) return;
    gesture = null;
    guides = { x: null, y: null };
    editor.endGesture();
  }

  function onDoubleClick(event: MouseEvent) {
    if (!editor.doc) return;
    const hit = hitTest(editor.doc.layers, measureLayer, toDoc(event));
    if (hit?.type === 'text') editor.requestTextFocus(hit.id);
  }

  const corners = ['nw', 'ne', 'sw', 'se'] as const;
</script>

<section
  bind:this={container}
  class="desk relative size-full min-h-0 overflow-hidden"
  aria-label={t('canvas.label')}
  onpointerdown={(event) => {
    if (event.target === container) editor.select(null);
  }}
>
  <div
    class="stage absolute"
    style:width="{display.width}px"
    style:height="{display.height}px"
    style:left="calc(50% - {display.width / 2}px)"
    style:top="calc(50% - {display.height / 2}px)"
  >
    <canvas bind:this={canvas} class="block size-full" aria-hidden="true"></canvas>
    <div
      bind:this={overlay}
      class="absolute inset-0 touch-none select-none"
      role="presentation"
      onpointerdown={onStagePointerDown}
      onpointermove={onPointerMove}
      onpointerup={onPointerUp}
      onpointercancel={onPointerUp}
      ondblclick={onDoubleClick}
    >
      {#if guides.x !== null}
        <div class="guide vertical" style:left="{guides.x * view}px"></div>
      {/if}
      {#if guides.y !== null}
        <div class="guide horizontal" style:top="{guides.y * view}px"></div>
      {/if}
      {#if selected && selectedSize && !selected.hidden}
        <div
          class="selection"
          class:locked={selected.locked}
          style:left="{selected.x * view}px"
          style:top="{selected.y * view}px"
          style:width="{selectedSize.width * view}px"
          style:height="{selectedSize.height * view}px"
          style:transform="translate(-50%, -50%) rotate({selected.rotation}deg)"
          aria-hidden="true"
          onpointerdown={onSelectionPointerDown}
        >
          {#if !selected.locked}
            {#each corners as corner (corner)}
              <span class="handle {corner}" role="presentation" onpointerdown={(event) => onHandlePointerDown(event, 'scale')}></span>
            {/each}
            {#if selected.type === 'text'}
              <span class="handle side w" role="presentation" onpointerdown={(event) => onHandlePointerDown(event, 'width')}></span>
              <span class="handle side e" role="presentation" onpointerdown={(event) => onHandlePointerDown(event, 'width')}></span>
            {/if}
            <span class="stem"></span>
            <span class="handle rotate" role="presentation" onpointerdown={(event) => onHandlePointerDown(event, 'rotate')}></span>
          {/if}
        </div>
      {/if}
    </div>
  </div>

  {#if dragging}
    <div class="drop-hint pointer-events-none absolute inset-x-0 bottom-6 flex justify-center">
      <p class="m-0 rounded-sm border border-on-accent bg-accent px-4 py-2 font-semibold text-on-accent shadow-[var(--shadow-raised)]">
        {t('drop.addLayer')}
      </p>
    </div>
  {/if}
</section>

<style>
  .desk {
    background-color: var(--color-bg-desk);
  }
  .stage {
    background-color: #ffffff;
    background-image: conic-gradient(#e6e7ea 25%, transparent 0 50%, #e6e7ea 0 75%, transparent 0);
    background-size: 16px 16px;
    box-shadow: var(--shadow-raised);
  }
  .selection {
    position: absolute;
    box-sizing: content-box;
    margin: -1px;
    border: 1px solid #000000;
    outline: 2px solid #ffd400;
    cursor: move;
  }
  .selection.locked {
    outline-style: dashed;
    cursor: default;
  }
  .handle {
    position: absolute;
    inline-size: 12px;
    block-size: 12px;
    margin: -6px;
    border: 1.5px solid #000000;
    border-radius: var(--radius);
    background: #ffd400;
    touch-action: none;
  }
  .handle::after {
    content: '';
    position: absolute;
    inset: -8px;
  }
  .nw {
    left: 0;
    top: 0;
    cursor: nwse-resize;
  }
  .se {
    left: 100%;
    top: 100%;
    cursor: nwse-resize;
  }
  .ne {
    left: 100%;
    top: 0;
    cursor: nesw-resize;
  }
  .sw {
    left: 0;
    top: 100%;
    cursor: nesw-resize;
  }
  .side {
    block-size: 18px;
    inline-size: 8px;
    margin: -9px -4px;
    top: 50%;
    cursor: ew-resize;
  }
  .side.w {
    left: 0;
  }
  .side.e {
    left: 100%;
  }
  .stem {
    position: absolute;
    left: 50%;
    bottom: 100%;
    inline-size: 2px;
    block-size: 22px;
    margin-left: -1px;
    background: #000000;
    box-shadow: 0 0 0 1px #ffd400;
    pointer-events: none;
  }
  .rotate {
    left: 50%;
    top: -28px;
    inline-size: 14px;
    block-size: 14px;
    margin: -7px;
    border-radius: 50%;
    cursor: grab;
  }
  .guide {
    position: absolute;
    background: #ffd400;
    box-shadow: 0 0 0 1px #000000;
    pointer-events: none;
  }
  .guide.vertical {
    top: 0;
    bottom: 0;
    inline-size: 1px;
  }
  .guide.horizontal {
    left: 0;
    right: 0;
    block-size: 1px;
  }
</style>
