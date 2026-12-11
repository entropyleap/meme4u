<script lang="ts">
  import { Download, FilePlus2, Moon, Redo2, Sun, Undo2 } from '@lucide/svelte';
  import { editor } from '../lib/editor.svelte';
  import { i18n, modKey, setLocale, t } from '../lib/i18n.svelte';
  import { setTheme, theme } from '../lib/theme.svelte';

  let { onexport }: { onexport: () => void } = $props();

  function startOver() {
    if (editor.dirty && !confirm(t('confirm.new'))) return;
    editor.reset();
  }
</script>

<header class="flex min-h-14 items-center gap-2 border-b border-separator bg-panel px-3 sm:px-4">
  <a href="./" class="flex items-baseline gap-3 rounded-md no-underline" onclick={(e) => { if (editor.doc) e.preventDefault(); }}>
    <span class="font-display text-[1.625rem] leading-none tracking-[0.01em] text-ink">meme4u</span>
    <span class="hidden text-label text-ink-2 md:inline">{t('brand.tagline')}</span>
  </a>

  {#if editor.doc}
    <div class="ms-2 flex items-center gap-0.5 sm:ms-4">
      <button
        type="button"
        class="icon-btn"
        aria-label={t('action.undo')}
        title="{t('action.undo')} ({modKey}+Z)"
        disabled={!editor.canUndo}
        onclick={() => editor.undo()}
      >
        <Undo2 size={18} strokeWidth={2} aria-hidden="true" />
      </button>
      <button
        type="button"
        class="icon-btn"
        aria-label={t('action.redo')}
        title="{t('action.redo')} ({modKey}+Shift+Z)"
        disabled={!editor.canRedo}
        onclick={() => editor.redo()}
      >
        <Redo2 size={18} strokeWidth={2} aria-hidden="true" />
      </button>
    </div>
  {/if}

  <div class="ms-auto flex items-center gap-1">
    {#if editor.doc}
      <button type="button" class="btn btn-ghost hidden sm:inline-flex" onclick={startOver}>
        <FilePlus2 size={16} strokeWidth={2} aria-hidden="true" />
        {t('action.new')}
      </button>
      <button type="button" class="icon-btn sm:hidden" aria-label={t('action.new')} onclick={startOver}>
        <FilePlus2 size={18} strokeWidth={2} aria-hidden="true" />
      </button>
    {/if}
    <button
      type="button"
      class="icon-btn text-label font-semibold"
      aria-label={i18n.locale === 'en' ? t('locale.toZh') : t('locale.toEn')}
      title={i18n.locale === 'en' ? t('locale.toZh') : t('locale.toEn')}
      onclick={() => setLocale(i18n.locale === 'en' ? 'zh' : 'en')}
    >
      <span aria-hidden="true">{i18n.locale === 'en' ? '中' : 'EN'}</span>
    </button>
    <button
      type="button"
      class="icon-btn"
      aria-label={theme.value === 'dark' ? t('theme.toLight') : t('theme.toDark')}
      title={theme.value === 'dark' ? t('theme.toLight') : t('theme.toDark')}
      onclick={() => setTheme(theme.value === 'dark' ? 'light' : 'dark')}
    >
      {#if theme.value === 'dark'}
        <Sun size={18} strokeWidth={2} aria-hidden="true" />
      {:else}
        <Moon size={18} strokeWidth={2} aria-hidden="true" />
      {/if}
    </button>
    {#if editor.doc}
      <button type="button" class="btn btn-primary ms-1" onclick={onexport}>
        <Download size={16} strokeWidth={2.25} aria-hidden="true" />
        {t('action.export')}
      </button>
    {/if}
  </div>
</header>
