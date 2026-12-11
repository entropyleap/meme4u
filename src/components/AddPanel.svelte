<script lang="ts">
  import { ImagePlus, PanelTop, Rows2, Type } from '@lucide/svelte';
  import { editor } from '../lib/editor.svelte';
  import { modKey, t, type MessageKey } from '../lib/i18n.svelte';
  import { pickImageFile } from '../lib/io/pick';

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

<div class="flex flex-col gap-6 p-4">
  <section aria-labelledby="add-heading">
    <h2 id="add-heading" class="panel-heading mb-3">{t('add.heading')}</h2>
    <div class="grid grid-cols-2 gap-2 lg:grid-cols-1">
      <button type="button" class="tile" onclick={() => editor.addMemeCaptions()}>
        <Rows2 size={18} strokeWidth={2} aria-hidden="true" />
        {t('add.memeCaptions')}
      </button>
      <button type="button" class="tile" onclick={() => editor.addTopCaption()}>
        <PanelTop size={18} strokeWidth={2} aria-hidden="true" />
        {t('add.topCaption')}
      </button>
      <button type="button" class="tile" onclick={() => editor.addText()}>
        <Type size={18} strokeWidth={2} aria-hidden="true" />
        {t('add.text')}
      </button>
      <button type="button" class="tile" disabled={editor.busy} onclick={addImage}>
        <ImagePlus size={18} strokeWidth={2} aria-hidden="true" />
        {t('add.image')}
      </button>
    </div>
  </section>

  <section aria-labelledby="shortcut-heading" class="hidden lg:block">
    <h2 id="shortcut-heading" class="panel-heading mb-2">{t('add.shortcuts')}</h2>
    <dl class="m-0 grid gap-1.5 text-caption">
      {#each shortcuts as shortcut (shortcut.label)}
        <div class="flex items-baseline justify-between gap-3">
          <dt class="text-ink-2">{t(shortcut.label)}</dt>
          <dd class="m-0 shrink-0"><kbd class="kbd">{shortcut.keys}</kbd></dd>
        </div>
      {/each}
    </dl>
  </section>
</div>

<style>
  .tile {
    display: flex;
    align-items: center;
    gap: 0.625rem;
    min-block-size: 2.75rem;
    padding-inline: 0.75rem;
    border-radius: 0.625rem;
    border: 1px solid var(--color-border-separator);
    background: var(--color-bg-panel);
    color: var(--color-text);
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
    border-radius: 0.25rem;
    background: var(--color-bg-subtle);
    color: var(--color-text);
    white-space: nowrap;
  }
</style>
