<script lang="ts">
  import { Check, Copy, Download, RotateCcw, X } from '@lucide/svelte';
  import { editor } from '../lib/editor.svelte';
  import { ensureFonts } from '../lib/fonts';
  import { encodeGif } from '../lib/gif/pipeline';
  import { decimateDelays } from '../lib/gif/types';
  import { localeTag, t } from '../lib/i18n.svelte';
  import { canCopyImage, copyPng, downloadBlob, exportFileName, formatBytes, renderToBlob, type ExportFormat } from '../lib/io/export';
  import type { TextLayer } from '../lib/model/types';
  import { docSize } from '../lib/render/geometry';
  import { notify } from '../lib/toast.svelte';

  let { open = $bindable(false) }: { open: boolean } = $props();

  let dialog: HTMLDialogElement | undefined = $state();
  let format = $state<ExportFormat>('png');
  let quality = $state(0.92);
  let gifScale = $state(1);
  let gifStride = $state<1 | 2 | 3>(1);
  let gifColors = $state<64 | 128 | 256>(256);
  let retryTick = $state(0);

  let blob = $state<Blob | null>(null);
  let previewUrl = $state<string | null>(null);
  let rendering = $state(false);
  let progress = $state(0);
  let cancelled = $state(false);
  let done = $state<'download' | 'copy' | null>(null);
  let doneTimer: ReturnType<typeof setTimeout> | undefined;
  let renderId = 0;
  let abortController: AbortController | null = null;

  const animated = $derived(editor.isAnimated);
  const size = $derived(editor.doc ? docSize(editor.doc) : null);
  const outSize = $derived(
    size
      ? format === 'gif'
        ? { width: Math.max(1, Math.round(size.width * gifScale)), height: Math.max(1, Math.round(size.height * gifScale)) }
        : size
      : null,
  );
  const gifOutFrames = $derived(animated ? decimateDelays(editor.gifFrames, gifStride).length : 0);
  const copyable = canCopyImage();

  $effect(() => {
    if (!dialog) return;
    if (open && !dialog.open) {
      format = editor.isAnimated ? 'gif' : 'png';
      gifScale = 1;
      gifStride = 1;
      gifColors = 256;
      cancelled = false;
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  });

  $effect(() => {
    if (!open || !editor.doc) return;
    const currentFormat = format;
    const currentQuality = quality;
    const currentScale = gifScale;
    const currentStride = gifStride;
    const currentColors = gifColors;
    void retryTick;

    abortController?.abort();
    const controller = new AbortController();
    abortController = controller;
    const id = ++renderId;
    cancelled = false;

    const delay = currentFormat === 'jpeg' ? 120 : currentFormat === 'gif' ? 80 : 0;
    const timer = setTimeout(async () => {
      const doc = editor.snapshot();
      rendering = true;
      progress = 0;
      try {
        await ensureFonts(doc.layers.filter((layer): layer is TextLayer => layer.type === 'text'));
        if (id !== renderId || controller.signal.aborted) return;

        let result: Blob;
        if (currentFormat === 'gif' && editor.isAnimated) {
          result = await encodeGif(
            doc,
            editor.gifFrames,
            (assetId, frameIdx) => editor.image(assetId, frameIdx),
            {
              scale: currentScale,
              frameStride: currentStride,
              maxColors: currentColors,
              hasTransparency: editor.gifHasTransparency && doc.padding.top === 0 && doc.padding.bottom === 0,
              signal: controller.signal,
              onProgress: (ratio) => {
                if (id === renderId) progress = ratio;
              },
            },
          );
        } else {
          const staticFormat = currentFormat === 'jpeg' ? 'jpeg' : 'png';
          result = await renderToBlob(doc, (assetId) => editor.image(assetId, editor.frameIndex), staticFormat, currentQuality);
        }
        if (id !== renderId || controller.signal.aborted) return;
        setBlob(result);
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') {
          if (id === renderId) cancelled = true;
        } else if (id === renderId) {
          notify('export.failed', undefined, 'error');
        }
      } finally {
        if (id === renderId) rendering = false;
      }
    }, delay);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  });

  function setBlob(next: Blob | null) {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    blob = next;
    previewUrl = next ? URL.createObjectURL(next) : null;
  }

  function cancelEncoding() {
    abortController?.abort();
    cancelled = true;
    rendering = false;
  }

  function flash(kind: 'download' | 'copy') {
    done = kind;
    clearTimeout(doneTimer);
    doneTimer = setTimeout(() => (done = null), 1800);
  }

  function download() {
    if (!blob) return;
    downloadBlob(blob, exportFileName(format));
    editor.markExported();
    flash('download');
  }

  async function copy() {
    if (!blob || format !== 'png') return;
    try {
      await copyPng(blob);
      editor.markExported();
      flash('copy');
    } catch {
      notify('export.copyFailed', undefined, 'error');
    }
  }

  function onClose() {
    open = false;
    renderId++;
    abortController?.abort();
    abortController = null;
    rendering = false;
    cancelled = false;
    setBlob(null);
    done = null;
  }
</script>

<dialog
  bind:this={dialog}
  class="sheet m-auto w-[min(36rem,calc(100%-2rem))] rounded-2xl border border-separator bg-panel p-0 text-ink shadow-[var(--shadow-raised)]"
  aria-labelledby="export-title"
  onclose={onClose}
  onclick={(event) => {
    if (event.target === dialog) open = false;
  }}
>
  <div class="flex max-h-[88dvh] flex-col gap-4 overflow-y-auto overscroll-contain p-5">
    <div class="flex items-center justify-between">
      <h2 id="export-title" class="m-0 text-base font-semibold">{t('export.title')}</h2>
      <button type="button" class="icon-btn -me-2" aria-label={t('export.close')} onclick={() => (open = false)}>
        <X size={18} strokeWidth={2} aria-hidden="true" />
      </button>
    </div>

    <div class="preview grid min-h-48 place-items-center overflow-hidden rounded-xl" aria-busy={rendering}>
      {#if previewUrl}
        <img src={previewUrl} alt={t('export.preview')} class="block max-h-[42dvh] max-w-full object-contain" class:opacity-50={rendering} />
      {:else if cancelled}
        <p class="m-0 text-label text-ink-2">{t('export.cancelled')}</p>
      {:else}
        <p class="m-0 text-label text-ink-2">
          {format === 'gif' ? t('export.encoding', { percent: Math.round(progress * 100) }) : t('export.rendering')}
        </p>
      {/if}
    </div>

    {#if format === 'gif' && rendering}
      <div class="flex items-center gap-3">
        <div
          class="h-2 flex-1 overflow-hidden rounded-sm bg-subtle"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress * 100)}
        >
          <div class="h-full bg-ink transition-[width] duration-150 ease-linear" style:width="{Math.round(progress * 100)}%"></div>
        </div>
        <span class="min-w-10 text-end text-label font-medium text-ink tabular-nums">{Math.round(progress * 100)}%</span>
        <button type="button" class="btn btn-secondary min-h-8 px-2.5 text-label" onclick={cancelEncoding}>
          {t('export.cancel')}
        </button>
      </div>
    {:else}
      <p class="m-0 text-label text-ink-2 tabular-nums" aria-live="polite">
        {#if outSize && blob && !rendering}
          {#if format === 'gif'}
            {t('export.gifMeta', {
              width: outSize.width,
              height: outSize.height,
              frames: gifOutFrames,
              size: formatBytes(blob.size, localeTag()),
            })}
          {:else}
            {t('export.meta', { width: outSize.width, height: outSize.height, size: formatBytes(blob.size, localeTag()) })}
          {/if}
        {:else if cancelled}
          {t('export.cancelled')}
        {:else}
          {t('export.rendering')}
        {/if}
      </p>
    {/if}

    <div class="flex flex-wrap items-end gap-x-5 gap-y-3">
      <fieldset class="m-0 border-0 p-0">
        <legend class="field-label">{t('export.format')}</legend>
        <div class="segmented">
          {#if animated}
            <label><input type="radio" name="export-format" value="gif" bind:group={format} /><span>GIF</span></label>
          {/if}
          <label><input type="radio" name="export-format" value="png" bind:group={format} /><span>PNG</span></label>
          <label><input type="radio" name="export-format" value="jpeg" bind:group={format} /><span>JPG</span></label>
        </div>
      </fieldset>

      {#if format === 'jpeg'}
        <div class="min-w-40 flex-1">
          <label class="field-label" for="export-quality">{t('export.quality')} <span class="tabular-nums">{Math.round(quality * 100)}</span></label>
          <input id="export-quality" type="range" min="0.5" max="1" step="0.01" bind:value={quality} />
        </div>
      {/if}

      {#if format === 'gif'}
        <fieldset class="m-0 border-0 p-0">
          <legend class="field-label">{t('export.scale')}</legend>
          <div class="segmented">
            <label><input type="radio" name="gif-scale" value={1} bind:group={gifScale} /><span>100%</span></label>
            <label><input type="radio" name="gif-scale" value={0.75} bind:group={gifScale} /><span>75%</span></label>
            <label><input type="radio" name="gif-scale" value={0.5} bind:group={gifScale} /><span>50%</span></label>
          </div>
        </fieldset>

        <fieldset class="m-0 border-0 p-0">
          <legend class="field-label">{t('export.fps')}</legend>
          <div class="segmented">
            <label><input type="radio" name="gif-stride" value={1} bind:group={gifStride} /><span>{t('export.fpsFull')}</span></label>
            <label><input type="radio" name="gif-stride" value={2} bind:group={gifStride} /><span>{t('export.fpsHalf')}</span></label>
            <label><input type="radio" name="gif-stride" value={3} bind:group={gifStride} /><span>{t('export.fpsThird')}</span></label>
          </div>
        </fieldset>

        <fieldset class="m-0 border-0 p-0">
          <legend class="field-label">{t('export.colors')}</legend>
          <div class="segmented">
            <label><input type="radio" name="gif-colors" value={256} bind:group={gifColors} /><span>256</span></label>
            <label><input type="radio" name="gif-colors" value={128} bind:group={gifColors} /><span>128</span></label>
            <label><input type="radio" name="gif-colors" value={64} bind:group={gifColors} /><span>64</span></label>
          </div>
        </fieldset>
      {/if}
    </div>

    <div class="flex flex-wrap justify-end gap-2 pt-1">
      {#if cancelled && format === 'gif'}
        <button type="button" class="btn btn-secondary" onclick={() => retryTick++}>
          <RotateCcw size={16} strokeWidth={2} aria-hidden="true" />
          {t('export.retry')}
        </button>
      {/if}
      {#if copyable && format === 'png'}
        <button type="button" class="btn btn-secondary" disabled={!blob || rendering} onclick={copy}>
          <span class="swap" class:done={done === 'copy'} aria-hidden="true">
            <Copy size={16} strokeWidth={2} />
            <Check size={16} strokeWidth={2.5} />
          </span>
          {done === 'copy' ? t('export.copied') : t('export.copy')}
        </button>
      {/if}
      <button type="button" class="btn btn-primary" disabled={!blob || rendering} onclick={download}>
        <span class="swap" class:done={done === 'download'} aria-hidden="true">
          <Download size={16} strokeWidth={2.25} />
          <Check size={16} strokeWidth={2.5} />
        </span>
        {done === 'download' ? t('export.downloaded') : t('export.download')}
      </button>
    </div>
  </div>
</dialog>

<style>
  .preview {
    background-color: var(--color-bg-subtle);
    background-image: conic-gradient(var(--color-bg-desk) 25%, transparent 0 50%, var(--color-bg-desk) 0 75%, transparent 0);
    background-size: 16px 16px;
  }
  .segmented {
    display: inline-flex;
    padding: 0.1875rem;
    border-radius: var(--radius);
    background: var(--color-bg-subtle);
  }
  .segmented label {
    position: relative;
  }
  .segmented input {
    position: absolute;
    opacity: 0;
    inset: 0;
    margin: 0;
    cursor: pointer;
  }
  .segmented span {
    display: block;
    min-inline-size: 2.75rem;
    padding: 0.25rem 0.625rem;
    border-radius: var(--radius);
    border: 1px solid transparent;
    text-align: center;
    font-size: var(--text-label);
    font-weight: 600;
    color: var(--color-text-secondary);
    white-space: nowrap;
    transition-property: background-color, color;
    transition-duration: 150ms;
    transition-timing-function: ease-out;
  }
  .segmented input:checked + span {
    background: var(--color-bg-panel);
    color: var(--color-text);
    box-shadow: 0 0 0 1px var(--color-border-control);
  }
  .segmented input:focus-visible + span {
    outline: 2px solid var(--color-focus);
    outline-offset: 2px;
  }
  .swap {
    display: inline-grid;
  }
  .swap > :global(svg) {
    grid-area: 1 / 1;
    transition-property: opacity, scale, filter;
    transition-duration: 300ms;
    transition-timing-function: cubic-bezier(0.2, 0, 0, 1);
  }
  .swap > :global(svg:last-child),
  .swap.done > :global(svg:first-child) {
    opacity: 0;
    scale: 0.25;
    filter: blur(4px);
  }
  .swap.done > :global(svg:last-child) {
    opacity: 1;
    scale: 1;
    filter: blur(0);
  }
  @media (prefers-reduced-motion: reduce) {
    .swap > :global(svg) {
      scale: 1 !important;
      filter: none !important;
    }
  }
</style>
