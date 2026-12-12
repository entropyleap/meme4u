<script lang="ts">
  import { Eye, EyeOff, Image as ImageIcon, Lock, LockOpen, Type } from '@lucide/svelte';
  import { editor } from '../lib/editor.svelte';
  import { t } from '../lib/i18n.svelte';
  import type { Layer } from '../lib/model/types';

  const layers = $derived([...(editor.doc?.layers ?? [])].reverse());

  function nameOf(layer: Layer): string {
    if (layer.type === 'image') return layer.label || t('layer.image');
    const text = layer.text.replace(/\s+/g, ' ').trim();
    return text || t('layer.untitled');
  }
</script>

<section class="border-t border-separator p-4" aria-labelledby="layers-heading">
  <h2 id="layers-heading" class="panel-heading mb-2">{t('layer.heading')}</h2>
  {#if layers.length === 0}
    <p class="m-0 text-label text-ink-2">{t('layer.empty')}</p>
  {:else}
    <ul class="m-0 flex list-none flex-col gap-0.5 p-0">
      {#each layers as layer (layer.id)}
        {@const name = nameOf(layer)}
        <li class="row" class:selected={editor.selectedId === layer.id} class:dim={layer.hidden}>
          <button
            type="button"
            class="icon-btn sm shrink-0"
            aria-label={layer.hidden ? t('layer.show', { name }) : t('layer.hide', { name })}
            onclick={() => editor.updateLayer(layer.id, { hidden: !layer.hidden })}
          >
            {#if layer.hidden}
              <EyeOff size={15} strokeWidth={2} aria-hidden="true" />
            {:else}
              <Eye size={15} strokeWidth={2} aria-hidden="true" />
            {/if}
          </button>
          <button
            type="button"
            class="name"
            aria-current={editor.selectedId === layer.id ? 'true' : undefined}
            onclick={() => editor.select(layer.id)}
            ondblclick={() => layer.type === 'text' && editor.requestTextFocus(layer.id)}
          >
            {#if layer.type === 'text'}
              <Type size={14} strokeWidth={2} class="shrink-0 text-ink-2" aria-hidden="true" />
            {:else}
              <ImageIcon size={14} strokeWidth={2} class="shrink-0 text-ink-2" aria-hidden="true" />
            {/if}
            <span class="truncate" title={name}>{name}</span>
          </button>
          <button
            type="button"
            class="icon-btn sm shrink-0"
            aria-label={layer.locked ? t('layer.unlock', { name }) : t('layer.lock', { name })}
            aria-pressed={layer.locked}
            onclick={() => editor.updateLayer(layer.id, { locked: !layer.locked })}
          >
            {#if layer.locked}
              <Lock size={14} strokeWidth={2} aria-hidden="true" />
            {:else}
              <LockOpen size={14} strokeWidth={2} aria-hidden="true" />
            {/if}
          </button>
        </li>
      {/each}
    </ul>
  {/if}
</section>

<style>
  .row {
    display: flex;
    align-items: center;
    gap: 0.25rem;
    padding: 0.125rem;
    border-radius: var(--radius);
    border: 1px solid transparent;
  }
  .row.selected {
    background: var(--color-bg-subtle);
    border-color: var(--color-border-control);
  }
  .row.dim .name {
    color: var(--color-text-secondary);
  }
  .name {
    display: flex;
    flex: 1;
    min-inline-size: 0;
    align-items: center;
    gap: 0.5rem;
    min-block-size: 1.75rem;
    padding-inline: 0.25rem;
    border-radius: var(--radius);
    color: var(--color-text);
    text-align: start;
  }
</style>
