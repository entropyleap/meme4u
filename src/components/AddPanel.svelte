<script lang="ts">
  import { ImagePlus, PanelTop, Rows2, Type } from '@lucide/svelte';
  import { editor } from '../lib/editor.svelte';
  import { modKey, t, type MessageKey } from '../lib/i18n.svelte';
  import { pickImageFile } from '../lib/io/pick';
  import AiMemePanel from './AiMemePanel.svelte';
  import StickerTray from './StickerTray.svelte';

  let { onopensettings }: { onopensettings: () => void } = $props();

  async function addImage() {
    const file = await pickImageFile();
    if (file) await editor.addImageFile(file);
  }

  const shortcuts: { keys: string; label: MessageKey }[] = [
    { keys: `${modKey}+Z`, label: 'shortcut.undo' },
    { keys: `${modKey}+Shift+Z`, label: 'shortcut.redo' },
    { keys: `${modKey}+D`, label: 'shortcut.duplicate' },
    { keys: 'Delete', label: 'shortcut.delete' },
    { keys: '← ↑ → ↓', label: 'shortcut.nudge' },
    { keys: `${modKey}+V`, label: 'shortcut.paste' },
  ];
</script>

<div class="flex min-h-0 flex-col gap-4 p-3.5">
  <AiMemePanel {onopensettings} />

  <section aria-labelledby="add-heading" class="shrink-0">
    <h2 id="add-heading" class="panel-heading mb-2.5">{t('add.heading')}</h2>
    <div class="grid grid-cols-2 gap-1.5">
      <button type="button" class="tile col-span-2" onclick={() => editor.addMemeCaptions()}>
        <Rows2 size={16} strokeWidth={2} aria-hidden="true" class="shrink-0" />
        <span>{t('add.memeCaptions')}</span>
      </button>
      <button type="button" class="tile col-span-2" onclick={() => editor.addTopCaption()}>
        <PanelTop size={16} strokeWidth={2} aria-hidden="true" class="shrink-0" />
        <span>{t('add.topCaption')}</span>
      </button>
      <button type="button" class="tile" onclick={() => editor.addText()}>
        <Type size={16} strokeWidth={2} aria-hidden="true" class="shrink-0" />
        <span>{t('add.text')}</span>
      </button>
      <button type="button" class="tile" disabled={editor.busy} onclick={addImage}>
        <ImagePlus size={16} strokeWidth={2} aria-hidden="true" class="shrink-0" />
        <span>{t('add.image')}</span>
      </button>
    </div>
  </section>

  <StickerTray />

  <details class="hidden shrink-0 border-t border-separator pt-3 lg:block">
    <summary class="panel-heading cursor-pointer select-none">{t('add.shortcuts')}</summary>
    <dl class="mt-2 mb-0 grid gap-1.5 text-caption">
      {#each shortcuts as shortcut (shortcut.label)}
        <div class="flex items-baseline justify-between gap-2">
          <dt class="text-ink-2">{t(shortcut.label)}</dt>
          <dd class="m-0 shrink-0"><kbd class="kbd">{shortcut.keys}</kbd></dd>
        </div>
      {/each}
    </dl>
  </details>
</div>

<style>
  .tile {
    display: flex;
    align-items: center;
    gap: 0.375rem;
    min-block-size: 2.375rem;
    padding-inline: 0.5rem;
    border-radius: var(--radius);
    border: 1px solid var(--color-border-separator);
    background: var(--color-bg-panel);
    color: var(--color-text);
    font-size: var(--text-label);
    font-weight: 600;
    text-align: start;
    transition-property: background-color, border-color, scale;
    transition-duration: 150ms;
    transition-timing-function: ease-out;
  }
  .tile:not(:disabled):active {
    scale: 0.96;
  }
  .tile:disabled {
    opacity: 0.45;
  }
  @media (hover: hover) {
    .tile:not(:disabled):hover {
      background: var(--color-bg-subtle);
      border-color: var(--color-border-control);
    }
  }
  .kbd {
    font-family: inherit;
    font-size: var(--text-caption);
    font-variant-numeric: tabular-nums;
    padding: 0.0625rem 0.375rem;
    border-radius: var(--radius);
    background: var(--color-bg-subtle);
    color: var(--color-text);
    white-space: nowrap;
  }
</style>
