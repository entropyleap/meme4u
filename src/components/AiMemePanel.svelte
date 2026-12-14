<script lang="ts">
  import { KeyRound, LoaderCircle, Sparkles, WandSparkles } from '@lucide/svelte';
  import { onMount } from 'svelte';
  import { AiClientError, ai, captureBasePreviewDataUrl, type MemeCaptionSuggestion, type MemeStyle } from '../lib/ai.svelte';
  import { editor } from '../lib/editor.svelte';
  import { i18n, t, type MessageKey } from '../lib/i18n.svelte';
  import { notify } from '../lib/toast.svelte';

  let { onopensettings }: { onopensettings: () => void } = $props();

  let mode = $state<'caption' | 'generate'>('caption');
  let style = $state<MemeStyle>('auto');
  let topic = $state('');
  let imagePrompt = $state('');
  let errorText = $state('');
  let suggestSettings = $state(false);

  const STYLES: { id: MemeStyle; label: MessageKey }[] = [
    { id: 'auto', label: 'ai.style.auto' },
    { id: 'roast', label: 'ai.style.roast' },
    { id: 'work', label: 'ai.style.work' },
    { id: 'absurd', label: 'ai.style.absurd' },
    { id: 'classic', label: 'ai.style.classic' },
  ];

  onMount(() => {
    void ai.ensureStatus();
  });

  function formatAiError(err: unknown): { message: string; openSettings: boolean } {
    if (err instanceof AiClientError) {
      if (err.code === 'AI_NOT_CONFIGURED' || err.code === 'AI_IMAGE_NOT_CONFIGURED') {
        return { message: t('ai.error.notConfigured'), openSettings: true };
      }
      if (err.code === 'DAILY_QUOTA_EXCEEDED' || err.code === 'GLOBAL_QUOTA_EXCEEDED') {
        return { message: t('ai.error.quota'), openSettings: true };
      }
      if (err.code === 'RATE_LIMITED' || err.code === 'BUSY') {
        return { message: t('ai.error.rateLimit'), openSettings: false };
      }
      if (err.code === 'IMAGE_PROVIDER_UNSUPPORTED') {
        return { message: t('ai.error.imageUnsupported'), openSettings: true };
      }
      if (err.code === 'VISION_NOT_SUPPORTED') {
        return { message: t('ai.error.visionUnsupported'), openSettings: true };
      }
      if (err.code === 'HUMAN_CHECK_FAILED' || err.code === 'TURNSTILE_FAILED') {
        return { message: t('ai.error.humanCheck'), openSettings: false };
      }
      if (err.code === 'HUMAN_CHECK_UNAVAILABLE' || err.code === 'BYOK_HOST_NOT_ALLOWED') {
        return { message: t('ai.error.customHostUnavailable'), openSettings: true };
      }
      if (err.status === 401) {
        return { message: t('ai.error.auth'), openSettings: true };
      }
      return { message: t('ai.error.generic', { reason: err.message }), openSettings: err.suggestSettings };
    }
    return {
      message: t('ai.error.generic', { reason: err instanceof Error ? err.message : 'Unknown error' }),
      openSettings: false,
    };
  }

  async function runCaption() {
    if (!editor.doc || ai.busyCaption) return;
    errorText = '';
    suggestSettings = false;
    try {
      const dataUrl = captureBasePreviewDataUrl(editor.doc, (id) => editor.image(id));
      const suggestions = await ai.requestCaptions({
        imageDataUrl: dataUrl,
        locale: i18n.locale,
        style,
        topic: topic.trim(),
      });
      if (suggestions[0]) {
        await applySuggestion(suggestions[0], 0);
      }
    } catch (err) {
      const formatted = formatAiError(err);
      errorText = formatted.message;
      suggestSettings = formatted.openSettings;
    }
  }

  async function applySuggestion(item: MemeCaptionSuggestion, index: number) {
    ai.activeSuggestionIndex = index;
    await editor.applyAiCaption(item);
    notify('ai.applied');
  }

  async function runGenerate(event: SubmitEvent) {
    event.preventDefault();
    const prompt = imagePrompt.trim();
    if (!prompt || ai.busyGenerate) return;
    errorText = '';
    suggestSettings = false;
    try {
      const { file, suggestions } = await ai.requestGenerate({
        prompt,
        locale: i18n.locale,
        style,
      });
      await editor.open(file);
      if (suggestions[0]) {
        await editor.applyAiCaption(suggestions[0]);
      }
      mode = 'caption';
      notify('ai.generated');
    } catch (err) {
      const formatted = formatAiError(err);
      errorText = formatted.message;
      suggestSettings = formatted.openSettings;
    }
  }
</script>

<section aria-labelledby="ai-panel-heading" class="shrink-0 border-b border-separator pb-3.5">
  <div class="mb-2 flex items-center justify-between gap-1.5">
    <h2 id="ai-panel-heading" class="panel-heading flex items-center gap-1.5">
      <Sparkles size={15} strokeWidth={2.25} aria-hidden="true" />
      {t('ai.heading')}
    </h2>
    <button
      type="button"
      class="settings-chip"
      aria-label={t('ai.openSettings')}
      title={t('ai.openSettings')}
      onclick={onopensettings}
    >
      <KeyRound size={12} strokeWidth={2} aria-hidden="true" />
      {#if ai.hasCustomKey}
        <span>{t('ai.byokBadge')}</span>
      {/if}
    </button>
  </div>

  <div class="ai-tabs mb-2.5" role="tablist" aria-label={t('ai.heading')}>
    <button
      type="button"
      role="tab"
      class="ai-tab"
      aria-selected={mode === 'caption'}
      onclick={() => {
        mode = 'caption';
        errorText = '';
      }}
    >
      {t('ai.tabCaption')}
    </button>
    <button
      type="button"
      role="tab"
      class="ai-tab"
      aria-selected={mode === 'generate'}
      onclick={() => {
        mode = 'generate';
        errorText = '';
      }}
    >
      {t('ai.tabGenerate')}
    </button>
  </div>

  <div class="mb-2 flex flex-wrap gap-1" role="group" aria-label="Meme style">
    {#each STYLES as item (item.id)}
      <button
        type="button"
        class="style-chip"
        aria-pressed={style === item.id}
        onclick={() => (style = item.id)}
      >
        {t(item.label)}
      </button>
    {/each}
  </div>

  {#if mode === 'caption'}
    <div class="flex flex-col gap-2">
      <input
        type="text"
        class="input text-caption"
        placeholder={t('ai.topicPlaceholder')}
        maxlength={120}
        bind:value={topic}
        onkeydown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            void runCaption();
          }
        }}
      />
      <button
        type="button"
        class="btn btn-primary w-full text-label"
        disabled={ai.busyCaption || !editor.doc}
        onclick={runCaption}
      >
        {#if ai.busyCaption}
          <LoaderCircle size={15} strokeWidth={2.25} class="animate-spin" aria-hidden="true" />
          {t('ai.captioning')}
        {:else}
          <Sparkles size={15} strokeWidth={2.25} aria-hidden="true" />
          {t('ai.captionBtn')}
        {/if}
      </button>

      {#if ai.remainingDailyCaption !== null && !ai.hasCustomKey}
        <p class="m-0 text-caption text-ink-2 tabular-nums">
          {t('ai.remaining', { count: ai.remainingDailyCaption })}
        </p>
      {/if}

      {#if ai.suggestions.length > 0}
        <div class="flex flex-col gap-1.5 pt-0.5">
          <p class="m-0 text-caption text-ink-2">{t('ai.suggestionsHint')}</p>
          {#each ai.suggestions as item, idx (idx)}
            <button
              type="button"
              class="suggestion-card"
              class:active={ai.activeSuggestionIndex === idx}
              onclick={() => applySuggestion(item, idx)}
            >
              <span class="flex items-center justify-between gap-1 text-[11px] text-ink-2">
                <span class="font-semibold">{item.tag || `#${idx + 1}`}</span>
                <span>{item.layout === 'top-caption' ? t('ai.layout.topCaption') : t('ai.layout.topBottom')}</span>
              </span>
              <span class="block text-left text-caption leading-snug font-medium text-ink">
                {item.top}{item.bottom ? ` / ${item.bottom}` : ''}
              </span>
            </button>
          {/each}
        </div>
      {/if}
    </div>
  {:else}
    <form class="flex flex-col gap-2" onsubmit={runGenerate}>
      <textarea
        rows="2"
        class="input text-caption"
        maxlength={400}
        placeholder={t('ai.promptPlaceholder')}
        bind:value={imagePrompt}
      ></textarea>
      <button
        type="submit"
        class="btn btn-primary w-full text-label"
        disabled={ai.busyGenerate || !imagePrompt.trim()}
      >
        {#if ai.busyGenerate}
          <LoaderCircle size={15} strokeWidth={2.25} class="animate-spin" aria-hidden="true" />
          {t('ai.generating')}
        {:else}
          <WandSparkles size={15} strokeWidth={2.25} aria-hidden="true" />
          {t('ai.generateBtn')}
        {/if}
      </button>
      {#if ai.remainingDailyImage !== null && !ai.hasCustomKey}
        <p class="m-0 text-caption text-ink-2 tabular-nums">
          {t('ai.remaining', { count: ai.remainingDailyImage })}
        </p>
      {/if}
    </form>
  {/if}

  {#if errorText}
    <div role="alert" class="mt-2 rounded-sm border border-danger/40 bg-subtle p-2 text-caption text-danger">
      <p class="m-0 leading-snug">{errorText}</p>
      {#if suggestSettings}
        <button type="button" class="mt-1.5 font-semibold underline text-ink" onclick={onopensettings}>
          {t('ai.openSettings')} →
        </button>
      {/if}
    </div>
  {/if}
</section>

<style>
  .settings-chip {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    min-block-size: 1.625rem;
    padding: 0 0.4375rem;
    border-radius: var(--radius);
    border: 1px solid var(--color-border-separator);
    background: var(--color-bg-subtle);
    color: var(--color-text-secondary);
    font-size: 0.7rem;
    font-weight: 600;
  }
  @media (hover: hover) {
    .settings-chip:hover {
      border-color: var(--color-border-control);
      color: var(--color-text);
    }
  }
  .ai-tabs {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.125rem;
    padding: 0.1875rem;
    border-radius: var(--radius);
    background: var(--color-bg-subtle);
  }
  .ai-tab {
    min-block-size: 1.75rem;
    border-radius: var(--radius);
    border: 1px solid transparent;
    font-size: var(--text-caption);
    font-weight: 600;
    color: var(--color-text-secondary);
  }
  .ai-tab[aria-selected='true'] {
    background: var(--color-bg-panel);
    color: var(--color-text);
    box-shadow: 0 0 0 1px var(--color-border-control);
  }
  .style-chip {
    padding: 0.125rem 0.4375rem;
    border-radius: var(--radius);
    border: 1px solid var(--color-border-separator);
    background: var(--color-bg-panel);
    color: var(--color-text-secondary);
    font-size: 0.72rem;
    font-weight: 600;
  }
  .style-chip[aria-pressed='true'] {
    background: var(--color-text);
    color: var(--color-bg-panel);
    border-color: var(--color-text);
  }
  .suggestion-card {
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
    padding: 0.4375rem 0.5rem;
    border-radius: var(--radius);
    border: 1px solid var(--color-border-separator);
    background: var(--color-bg-panel);
    text-align: start;
    transition-property: background-color, border-color;
    transition-duration: 120ms;
  }
  .suggestion-card.active {
    background: var(--color-bg-subtle);
    border-color: var(--color-border-control);
  }
  @media (hover: hover) {
    .suggestion-card:hover {
      border-color: var(--color-border-control);
      background: var(--color-bg-subtle);
    }
  }
</style>
