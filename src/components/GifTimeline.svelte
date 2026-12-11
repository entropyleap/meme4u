<script lang="ts">
  import { Pause, Play } from '@lucide/svelte';
  import { editor } from '../lib/editor.svelte';
  import { t } from '../lib/i18n.svelte';

  let { paused = false }: { paused?: boolean } = $props();

  const totalFrames = $derived(editor.gifFrames.length);
  const seconds = $derived((editor.gifTotalMs / 1000).toFixed(1));

  $effect(() => {
    if (!editor.isAnimated || !editor.playing || paused) return;
    const current = editor.gifFrames[editor.frameIndex];
    const delay = current?.delay ?? 100;
    const timer = setTimeout(() => {
      editor.setFrame(editor.frameIndex + 1);
    }, delay);
    return () => clearTimeout(timer);
  });

  function onScrub(event: Event) {
    editor.playing = false;
    const value = Number((event.currentTarget as HTMLInputElement).value);
    if (Number.isFinite(value)) editor.setFrame(value);
  }
</script>

{#if editor.isAnimated}
  <div class="flex items-center gap-3 border-t border-separator bg-panel px-3 py-2 sm:px-4">
    <button
      type="button"
      class="icon-btn sm shrink-0"
      aria-label={editor.playing ? t('gif.pause') : t('gif.play')}
      title={editor.playing ? t('gif.pause') : t('gif.play')}
      onclick={() => editor.togglePlay()}
    >
      {#if editor.playing}
        <Pause size={16} strokeWidth={2.2} aria-hidden="true" />
      {:else}
        <Play size={16} strokeWidth={2.2} aria-hidden="true" />
      {/if}
    </button>

    <input
      type="range"
      class="min-w-0 flex-1"
      min={0}
      max={Math.max(0, totalFrames - 1)}
      step={1}
      value={editor.frameIndex}
      aria-label={t('gif.scrubber')}
      oninput={onScrub}
    />

    <span class="shrink-0 text-caption font-medium text-ink-2 tabular-nums">
      {t('gif.frame', { current: editor.frameIndex + 1, total: totalFrames })} · {seconds}s
    </span>
  </div>
{/if}
