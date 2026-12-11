<script lang="ts">
  import { Check, Copy, Download, X } from '@lucide/svelte';
  import { editor } from '../lib/editor.svelte';
  import { ensureFonts } from '../lib/fonts';
  import { localeTag, t } from '../lib/i18n.svelte';
  import { canCopyImage, copyPng, downloadBlob, exportFileName, formatBytes, renderToBlob, type ExportFormat } from '../lib/io/export';
  import type { TextLayer } from '../lib/model/types';
  import { docSize } from '../lib/render/geometry';
  import { notify } from '../lib/toast.svelte';

  let { open = $bindable(false) }: { open: boolean } = $props();

  let dialog: HTMLDialogElement | undefined = $state();
  let format = $state<ExportFormat>('png');
  let quality = $state(0.92);
  let blob = $state<Blob | null>(null);
  let previewUrl = $state<string | null>(null);
  let rendering = $state(false);
  let done = $state<'download' | 'copy' | null>(null);
  let doneTimer: ReturnType<typeof setTimeout> | undefined;
  let renderId = 0;

  const size = $derived(editor.doc ? docSize(editor.doc) : null);
  const copyable = canCopyImage();

  $effect(() => {
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  });

  $effect(() => {
    if (!open || !editor.doc) return;
    const currentFormat = format;
    const currentQuality = quality;
    const id = ++renderId;
    const timer = setTimeout(async () => {
      const doc = editor.snapshot();
      rendering = true;
      try {
        await ensureFonts(doc.layers.filter((layer): layer is TextLayer => layer.type === 'text'));
        const result = await renderToBlob(doc, editor.image, currentFormat, currentQuality);
        if (id !== renderId) return;
        setBlob(result);
      } catch {
        if (id === renderId) notify('export.failed', undefined, 'error');
      } finally {
        if (id === renderId) rendering = false;
      }
    }, currentFormat === 'jpeg' ? 120 : 0);
    return () => clearTimeout(timer);
  });

  function setBlob(next: Blob | null) {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    blob = next;
    previewUrl = next ? URL.createObjectURL(next) : null;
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
  <div class="flex flex-col gap-4 p-5">
    <div class="flex items-center justify-between">
      <h2 id="export-title" class="m-0 text-base font-semibold">{t('export.title')}</h2>
      <button type="button" class="icon-btn -me-2" aria-label={t('export.close')} onclick={() => (open = false)}>
        <X size={18} strokeWidth={2} aria-hidden="true" />
      </button>
    </div>

    <div class="preview grid min-h-48 place-items-center overflow-hidden rounded-xl" aria-busy={rendering}>
      {#if previewUrl}
        <img src={previewUrl} alt={t('export.preview')} class="block max-h-[48dvh] max-w-full object-contain" class:opacity-60={rendering} />
      {:else}
        <p class="m-0 text-label text-ink-2">{t('export.rendering')}</p>
      {/if}
    </div>

    <p class="m-0 text-label text-ink-2 tabular-nums" aria-live="polite">
      {#if size && blob && !rendering}
        {t('export.meta', { width: size.width, height: size.height, size: formatBytes(blob.size, localeTag()) })}
      {:else}
        {t('export.rendering')}
      {/if}
    </p>

    <div class="flex flex-wrap items-end gap-x-6 gap-y-3">
      <fieldset class="m-0 border-0 p-0">
        <legend class="field-label">{t('export.format')}</legend>
        <div class="segmented">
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
    </div>

    <div class="flex flex-wrap justify-end gap-2 pt-1">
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
    border-radius: 0.5rem;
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
    min-inline-size: 3.5rem;
    padding: 0.3125rem 0.75rem;
    border-radius: 0.3125rem;
    text-align: center;
    font-weight: 600;
    color: var(--color-text-secondary);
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
