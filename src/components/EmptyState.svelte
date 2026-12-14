<script lang="ts">
  import { ClipboardPaste, ImageUp, KeyRound, LoaderCircle, LockKeyhole, Square, WandSparkles } from '@lucide/svelte';
  import { AiClientError, ai, type MemeStyle } from '../lib/ai.svelte';
  import { editor } from '../lib/editor.svelte';
  import { i18n, modKey, t, type MessageKey } from '../lib/i18n.svelte';
  import { pickImageFile, readClipboardImage } from '../lib/io/pick';
  import { notify } from '../lib/toast.svelte';

  let { dragging, onopensettings }: { dragging: boolean; onopensettings: () => void } = $props();

  let prompt = $state('');
  let style = $state<MemeStyle>('auto');
  let aiError = $state('');
  let suggestSettings = $state(false);

  const STYLES: { id: MemeStyle; label: MessageKey }[] = [
    { id: 'auto', label: 'ai.style.auto' },
    { id: 'roast', label: 'ai.style.roast' },
    { id: 'work', label: 'ai.style.work' },
    { id: 'absurd', label: 'ai.style.absurd' },
    { id: 'classic', label: 'ai.style.classic' },
  ];

  const lines = $derived(
    i18n.locale === 'zh' ? ['把图片或 GIF', '拖进来'] : ['Drop an image', 'or GIF here'],
  );

  async function choose() {
    const file = await pickImageFile();
    if (file) {
      ai.clearSuggestions();
      await editor.open(file);
    }
  }

  async function paste() {
    const result = await readClipboardImage();
    if (result === 'empty') notify('error.clipboardEmpty', undefined, 'error');
    else if (result === 'denied') notify('error.clipboardDenied', { mod: modKey }, 'error');
    else {
      ai.clearSuggestions();
      await editor.open(result);
    }
  }

  async function generateMeme(event: SubmitEvent) {
    event.preventDefault();
    const text = prompt.trim();
    if (!text || ai.busyGenerate) return;
    aiError = '';
    suggestSettings = false;
    try {
      const { file, suggestions } = await ai.requestGenerate({
        prompt: text,
        locale: i18n.locale,
        style,
      });
      await editor.open(file);
      if (suggestions[0]) {
        await editor.applyAiCaption(suggestions[0]);
      }
      notify('ai.generated');
    } catch (err) {
      if (err instanceof AiClientError) {
        if (err.code === 'AI_IMAGE_NOT_CONFIGURED' || err.code === 'AI_NOT_CONFIGURED') {
          aiError = t('ai.error.notConfigured');
          suggestSettings = true;
        } else if (err.code === 'DAILY_QUOTA_EXCEEDED' || err.code === 'GLOBAL_QUOTA_EXCEEDED') {
          aiError = t('ai.error.quota');
          suggestSettings = true;
        } else if (err.code === 'RATE_LIMITED' || err.code === 'BUSY') {
          aiError = t('ai.error.rateLimit');
        } else if (err.code === 'IMAGE_PROVIDER_UNSUPPORTED') {
          aiError = t('ai.error.imageUnsupported');
          suggestSettings = true;
        } else if (err.code === 'HUMAN_CHECK_FAILED' || err.code === 'TURNSTILE_FAILED') {
          aiError = t('ai.error.humanCheck');
        } else if (err.code === 'HUMAN_CHECK_UNAVAILABLE' || err.code === 'BYOK_HOST_NOT_ALLOWED') {
          aiError = t('ai.error.customHostUnavailable');
          suggestSettings = true;
        } else if (err.status === 401) {
          aiError = t('ai.error.auth');
          suggestSettings = true;
        } else {
          aiError = t('ai.error.generic', { reason: err.message });
          suggestSettings = err.suggestSettings;
        }
      } else {
        aiError = t('ai.error.generic', { reason: err instanceof Error ? err.message : 'Unknown error' });
      }
    }
  }
</script>

<section class="mx-auto flex min-h-full max-w-[42rem] flex-col items-center justify-center gap-6 px-4 py-8" aria-labelledby="empty-title">
  <div class="sticker enter" class:dragging aria-hidden="true">
    <div class="photo">
      {#if dragging}
        <p class="meme-line drop">{t('drop.open')}</p>
      {:else}
        <p class="meme-line" class:upper={i18n.locale === 'en'}>{lines[0]}</p>
        <p class="meme-line" class:upper={i18n.locale === 'en'}>{lines[1]}</p>
      {/if}
    </div>
  </div>

  <form class="ai-hero enter w-full max-w-[36rem]" style:--delay="80ms" onsubmit={generateMeme}>
    <label for="ai-meme-prompt" class="sr-only">{t('ai.heroLabel')}</label>
    <div class="ai-bar">
      <input
        id="ai-meme-prompt"
        type="text"
        class="ai-input"
        maxlength={400}
        placeholder={t('ai.promptPlaceholder')}
        bind:value={prompt}
        disabled={ai.busyGenerate}
      />
      <button
        type="submit"
        class="btn btn-primary ai-submit"
        disabled={ai.busyGenerate || !prompt.trim()}
      >
        {#if ai.busyGenerate}
          <LoaderCircle size={15} strokeWidth={2.25} class="animate-spin" aria-hidden="true" />
          {t('ai.generating')}
        {:else}
          <WandSparkles size={15} strokeWidth={2.25} aria-hidden="true" />
          {t('ai.generateBtn')}
        {/if}
      </button>
    </div>

    <div class="mt-2 flex flex-wrap items-center justify-between gap-2">
      <div class="flex flex-wrap items-center gap-1" role="group" aria-label="Meme style">
        {#each STYLES as item (item.id)}
          <button
            type="button"
            class="hero-chip"
            aria-pressed={style === item.id}
            onclick={() => (style = item.id)}
          >
            {t(item.label)}
          </button>
        {/each}
      </div>
      <button type="button" class="hero-settings" onclick={onopensettings}>
        <KeyRound size={12} strokeWidth={2} aria-hidden="true" />
        <span>{ai.hasCustomKey ? t('ai.byokBadge') : t('ai.openSettings')}</span>
      </button>
    </div>

    {#if aiError}
      <div role="alert" class="mt-2 rounded-sm border border-danger/40 bg-panel px-3 py-2 text-caption text-danger">
        <span>{aiError}</span>
        {#if suggestSettings}
          <button type="button" class="ms-2 font-semibold underline text-ink" onclick={onopensettings}>
            {t('ai.openSettings')} →
          </button>
        {/if}
      </div>
    {/if}
  </form>

  <div class="enter flex flex-col items-center gap-2.5 text-center" style:--delay="140ms">
    <h1 id="empty-title" class="sr-only">{t('empty.title')}</h1>
    <div class="flex flex-wrap items-center justify-center gap-2.5">
      <button type="button" class="btn btn-secondary" disabled={editor.busy || ai.busyGenerate} onclick={choose}>
        <ImageUp size={16} strokeWidth={2} aria-hidden="true" />
        {t('empty.chooseFile')}
      </button>
      <button type="button" class="btn btn-secondary" disabled={editor.busy || ai.busyGenerate} onclick={paste}>
        <ClipboardPaste size={16} strokeWidth={2} aria-hidden="true" />
        {t('empty.paste')}
      </button>
      <button type="button" class="btn btn-secondary" disabled={ai.busyGenerate} onclick={() => { ai.clearSuggestions(); editor.newBlank(); }}>
        <Square size={16} strokeWidth={2} aria-hidden="true" />
        {t('empty.blank')}
      </button>
    </div>
    <p class="text-label text-ink-2">{t('empty.hint', { mod: modKey })}</p>
  </div>

  <p class="enter flex items-center gap-1.5 text-center text-label text-ink-2" style:--delay="200ms">
    <LockKeyhole size={14} strokeWidth={2} class="shrink-0" aria-hidden="true" />
    {t('empty.privacy')}
  </p>
</section>

<style>
  .sticker {
    inline-size: min(100%, 28rem);
    padding: 0.5rem;
    border-radius: var(--radius);
    background: #ffffff;
    box-shadow: var(--shadow-sticker);
    rotate: -1.5deg;
  }
  .ai-bar {
    display: flex;
    flex-direction: column;
    overflow: hidden;
    border-radius: var(--radius);
    border: 1px solid var(--color-border-control);
    background: var(--color-bg-panel);
    box-shadow: var(--shadow-raised);
  }
  @media (min-width: 520px) {
    .ai-bar {
      flex-direction: row;
      align-items: stretch;
    }
  }
  .ai-input {
    min-block-size: 2.75rem;
    flex: 1;
    min-inline-size: 0;
    border: 0;
    background: transparent;
    padding-inline: 0.875rem;
    color: var(--color-text);
    font: inherit;
    outline: none;
  }
  .ai-input::placeholder {
    color: var(--color-text-secondary);
  }
  .ai-submit {
    border-radius: 0;
    border: 0;
    border-top: 1px solid var(--color-text-on-accent);
    min-block-size: 2.75rem;
    padding-inline: 1rem;
  }
  @media (min-width: 520px) {
    .ai-submit {
      border-top: 0;
      border-inline-start: 1px solid var(--color-text-on-accent);
    }
  }
  .hero-chip {
    padding: 0.1875rem 0.5rem;
    border-radius: var(--radius);
    border: 1px solid var(--color-border-separator);
    background: var(--color-bg-panel);
    color: var(--color-text-secondary);
    font-size: var(--text-caption);
    font-weight: 600;
  }
  .hero-chip[aria-pressed='true'] {
    background: var(--color-text);
    color: var(--color-bg-panel);
    border-color: var(--color-text);
  }
  .hero-settings {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    padding: 0.1875rem 0.5rem;
    border-radius: var(--radius);
    border: 1px solid var(--color-border-separator);
    background: var(--color-bg-panel);
    color: var(--color-text-secondary);
    font-size: var(--text-caption);
    font-weight: 600;
  }
  @media (hover: hover) {
    .hero-settings:hover {
      border-color: var(--color-border-control);
      color: var(--color-text);
    }
  }
  .photo {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    align-items: center;
    aspect-ratio: 4 / 3;
    padding: 1.25rem 1rem;
    border-radius: var(--radius);
    background-color: #2b2d31;
    background-image: conic-gradient(#33363b 25%, transparent 0 50%, #33363b 0 75%, transparent 0);
    background-size: 2rem 2rem;
    transition-property: background-color;
    transition-duration: 150ms;
    transition-timing-function: ease-out;
  }
  .dragging .photo {
    justify-content: center;
    background-color: var(--color-accent-solid);
    background-image: none;
  }
  .meme-line {
    margin: 0;
    font-family: var(--font-display);
    font-weight: 900;
    font-size: clamp(2rem, 7vw, 3.25rem);
    line-height: 1.1;
    text-align: center;
    text-wrap: balance;
    color: #ffffff;
    -webkit-text-stroke: 0.14em #000000;
    paint-order: stroke fill;
    letter-spacing: 0.01em;
  }
  .meme-line.upper {
    font-weight: 400;
    text-transform: uppercase;
  }
  .meme-line.drop {
    color: #000000;
    -webkit-text-stroke: 0;
  }

  .enter {
    animation: fade-in 300ms ease-out both;
    animation-delay: var(--delay, 0ms);
  }
  .sticker.enter {
    animation-name: fade-in;
  }
  @keyframes fade-in {
    from {
      opacity: 0;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .sticker.enter {
      animation: slap 300ms cubic-bezier(0.2, 0, 0, 1) both;
    }
    .enter:not(.sticker) {
      animation-name: rise;
    }
    @keyframes slap {
      from {
        opacity: 0;
        scale: 1.06;
        box-shadow: 0 30px 60px rgb(0 0 0 / 0.25);
      }
    }
    @keyframes rise {
      from {
        opacity: 0;
        translate: 0 12px;
        filter: blur(4px);
      }
    }
  }
</style>
