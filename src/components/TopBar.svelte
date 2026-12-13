<script lang="ts">
  import { Download, FilePlus2, Info, Moon, Redo2, Sparkles, Sun, Undo2 } from '@lucide/svelte';
  import { ai } from '../lib/ai.svelte';
  import { editor } from '../lib/editor.svelte';
  import { i18n, modKey, setLocale, t } from '../lib/i18n.svelte';
  import { setTheme, theme } from '../lib/theme.svelte';

  let { onexport, onabout, onaisettings }: { onexport: () => void; onabout: () => void; onaisettings: () => void } = $props();

  function startOver() {
    if (editor.dirty && !confirm(t('confirm.new'))) return;
    ai.clearSuggestions();
    editor.reset();
  }
</script>

<header class="flex min-h-14 min-w-0 items-center gap-1 border-b border-separator bg-panel px-2 sm:gap-2 sm:px-4">
  <a href="./" class="flex shrink-0 items-baseline gap-3 rounded-md no-underline" onclick={(e) => { if (editor.doc) e.preventDefault(); }}>
    <span class="font-display text-[1.35rem] leading-none tracking-[0.01em] text-ink sm:text-[1.625rem]">meme4u</span>
    <span class="hidden text-label text-ink-2 xl:inline">{t('brand.tagline')}</span>
  </a>

  <nav
    class="tool-switcher ms-1 sm:ms-3"
    class:hidden={!!editor.doc}
    class:md:inline-flex={!!editor.doc}
    aria-label={t('nav.toolsSwitcher')}
  >
    <a href="../xgrab/" class="tool-tab">Xgrab</a>
    <a href="./" class="tool-tab" aria-current="page" onclick={(e) => { if (editor.doc) e.preventDefault(); }}>meme4u</a>
  </nav>

  {#if editor.doc}
    <div class="ms-1 flex items-center gap-0 sm:ms-4 sm:gap-0.5">
      <button
        type="button"
        class="icon-btn max-sm:size-8"
        aria-label={t('action.undo')}
        title="{t('action.undo')} ({modKey}+Z)"
        disabled={!editor.canUndo}
        onclick={() => editor.undo()}
      >
        <Undo2 size={18} strokeWidth={2} aria-hidden="true" />
      </button>
      <button
        type="button"
        class="icon-btn max-sm:size-8"
        aria-label={t('action.redo')}
        title="{t('action.redo')} ({modKey}+Shift+Z)"
        disabled={!editor.canRedo}
        onclick={() => editor.redo()}
      >
        <Redo2 size={18} strokeWidth={2} aria-hidden="true" />
      </button>
    </div>
  {/if}

  <div class="ms-auto flex shrink-0 items-center gap-0.5 sm:gap-1">
    {#if editor.doc}
      <button type="button" class="btn btn-ghost hidden sm:inline-flex" onclick={startOver}>
        <FilePlus2 size={16} strokeWidth={2} aria-hidden="true" />
        {t('action.new')}
      </button>
      <button type="button" class="icon-btn max-sm:size-8 sm:hidden" aria-label={t('action.new')} onclick={startOver}>
        <FilePlus2 size={18} strokeWidth={2} aria-hidden="true" />
      </button>
    {/if}
    <button
      type="button"
      class="icon-btn max-sm:size-8"
      class:hidden={!!editor.doc}
      class:sm:inline-grid={!!editor.doc}
      aria-label={t('action.aiSettings')}
      title={t('action.aiSettings')}
      onclick={onaisettings}
    >
      <Sparkles size={18} strokeWidth={2} aria-hidden="true" />
    </button>
    <button
      type="button"
      class="icon-btn max-sm:size-8"
      class:hidden={!!editor.doc}
      class:sm:inline-grid={!!editor.doc}
      aria-label={t('action.about')}
      title={t('action.about')}
      onclick={onabout}
    >
      <Info size={18} strokeWidth={2} aria-hidden="true" />
    </button>
    <button
      type="button"
      class="icon-btn max-sm:size-8 text-label font-semibold"
      aria-label={i18n.locale === 'en' ? t('locale.toZh') : t('locale.toEn')}
      title={i18n.locale === 'en' ? t('locale.toZh') : t('locale.toEn')}
      onclick={() => setLocale(i18n.locale === 'en' ? 'zh' : 'en')}
    >
      <span aria-hidden="true">{i18n.locale === 'en' ? '中' : 'EN'}</span>
    </button>
    <button
      type="button"
      class="icon-btn max-sm:size-8"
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
      <button type="button" class="btn btn-primary ms-0.5 max-sm:px-2.5 max-[360px]:px-2 sm:ms-1" aria-label={t('action.export')} onclick={onexport}>
        <Download size={16} strokeWidth={2.25} aria-hidden="true" />
        <span class="max-[360px]:sr-only">{t('action.export')}</span>
      </button>
    {/if}
  </div>
</header>
