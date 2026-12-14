<script lang="ts">
  import { Eye, EyeOff, KeyRound, Trash2, X } from '@lucide/svelte';
  import { AI_PRESETS, ai, type ByokConfig, type ImageProtocol, type ProviderPreset } from '../lib/ai.svelte';
  import { humanCheckRequirement } from '../lib/human-check';
  import { t } from '../lib/i18n.svelte';
  import { notify } from '../lib/toast.svelte';

  let { open = $bindable(false) }: { open: boolean } = $props();

  let dialog: HTMLDialogElement | undefined;
  let draft = $state<ByokConfig>({ ...ai.byok });
  let showKey = $state(false);
  let showImgKey = $state(false);

  $effect(() => {
    const el = dialog;
    if (!el) return;
    if (open) {
      draft = { ...ai.byok };
      showKey = false;
      showImgKey = false;
      void ai.ensureStatus();
      if (!el.open) el.showModal();
    } else if (el.open) {
      el.close();
    }
  });

  function applyPreset(preset: ProviderPreset) {
    draft = {
      ...draft,
      enabled: true,
      baseUrl: preset.baseUrl,
      model: preset.model,
      imageModel: preset.imageModel || draft.imageModel,
      imageProtocol: preset.imageProtocol,
    };
  }

  const isDeepSeek = $derived(draft.baseUrl.toLowerCase().includes('deepseek.com'));
  const humanCheck = $derived(
    humanCheckRequirement({
      byokEnabled: draft.enabled,
      baseUrl: draft.baseUrl,
      apiKey: draft.apiKey,
      imageBaseUrl: draft.imageBaseUrl,
      imageApiKey: draft.imageApiKey,
      siteKey: ai.status?.turnstileSiteKey ?? null,
    }),
  );

  function save(event: SubmitEvent) {
    event.preventDefault();
    ai.saveByok(draft);
    notify('ai.settings.saved');
    open = false;
  }

  function clear() {
    ai.clearByok();
    draft = { ...ai.byok };
    notify('ai.settings.cleared');
  }
</script>

<dialog
  bind:this={dialog}
  onclose={() => (open = false)}
  onclick={(e) => {
    if (e.target === dialog) open = false;
  }}
  aria-labelledby="ai-settings-title"
  class="sheet m-auto w-[min(36rem,calc(100%-2rem))] rounded-2xl border border-separator bg-panel p-0 text-ink shadow-[var(--shadow-raised)]"
>
  <form class="flex max-h-[85dvh] flex-col" onsubmit={save}>
    <div class="flex items-center justify-between border-b border-separator px-5 py-3.5">
      <h2 id="ai-settings-title" class="flex items-center gap-2 text-base font-semibold">
        <KeyRound size={17} strokeWidth={2} aria-hidden="true" />
        {t('ai.settings.title')}
      </h2>
      <button type="button" class="icon-btn sm" aria-label={t('about.close')} onclick={() => (open = false)}>
        <X size={18} strokeWidth={2} aria-hidden="true" />
      </button>
    </div>

    <div class="flex flex-col gap-4 overflow-y-auto overscroll-contain px-5 py-4 text-ui">
      <div class="flex flex-wrap items-center gap-2 rounded-sm border border-separator bg-subtle px-3 py-2 text-caption text-ink-2">
        <span class="font-semibold text-ink">{t('ai.settings.serverStatus')}:</span>
        {#if ai.status}
          <span>
            {ai.status.captionEnabled
              ? t('ai.settings.captionReady', { limit: ai.status.limits.captionPerDay })
              : t('ai.settings.captionOff')}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {ai.status.imageEnabled
              ? t('ai.settings.imageReady', { limit: ai.status.limits.imagePerDay })
              : t('ai.settings.imageOff')}
          </span>
        {:else}
          <span>…</span>
        {/if}
      </div>

      <label class="flex cursor-pointer items-center gap-2.5 select-none">
        <input type="checkbox" class="size-4 accent-ink" bind:checked={draft.enabled} />
        <span class="font-medium text-ink">{t('ai.settings.useByok')}</span>
      </label>

      <div class="flex flex-col gap-3" class:opacity-55={!draft.enabled}>
        <div>
          <span class="field-label">{t('ai.settings.presets')}</span>
          <div class="flex flex-wrap gap-1.5">
            {#each AI_PRESETS as preset (preset.id)}
              <button
                type="button"
                class="preset-btn"
                onclick={() => applyPreset(preset)}
              >
                {preset.label}
              </button>
            {/each}
          </div>
          {#if isDeepSeek}
            <p class="mt-2 mb-0 rounded-sm border border-separator bg-subtle px-2.5 py-1.5 text-caption leading-snug text-ink-2">
              {t('ai.settings.deepseekNote')}
            </p>
          {/if}
        </div>

        <label class="block">
          <span class="field-label">{t('ai.settings.baseUrl')}</span>
          <input
            type="url"
            class="input font-mono text-label"
            placeholder="https://api.openai.com/v1"
            bind:value={draft.baseUrl}
            disabled={!draft.enabled}
          />
        </label>
        {#if humanCheck === 'required' && draft.enabled}
          <p class="-mt-1 mb-0 text-caption leading-snug text-ink-2">{t('ai.settings.customHostNote')}</p>
        {:else if humanCheck === 'unavailable'}
          <p class="-mt-1 mb-0 rounded-sm border border-separator bg-subtle px-2.5 py-1.5 text-caption leading-snug text-ink-2" role="alert">
            {t('ai.settings.customHostDisabled')}
          </p>
        {/if}

        <label class="block">
          <span class="field-label">{t('ai.settings.apiKey')}</span>
          <div class="flex gap-1.5">
            <input
              type={showKey ? 'text' : 'password'}
              class="input font-mono text-label"
              autocomplete="off"
              spellcheck="false"
              placeholder="sk-..."
              bind:value={draft.apiKey}
              disabled={!draft.enabled}
            />
            <button
              type="button"
              class="btn btn-secondary shrink-0 px-2.5"
              aria-label={showKey ? 'Hide key' : 'Show key'}
              disabled={!draft.enabled}
              onclick={() => (showKey = !showKey)}
            >
              {#if showKey}
                <EyeOff size={15} strokeWidth={2} aria-hidden="true" />
              {:else}
                <Eye size={15} strokeWidth={2} aria-hidden="true" />
              {/if}
            </button>
          </div>
        </label>

        <label class="block">
          <span class="field-label">{t('ai.settings.model')}</span>
          <input
            type="text"
            class="input font-mono text-label"
            placeholder="gpt-4o-mini"
            bind:value={draft.model}
            disabled={!draft.enabled}
          />
        </label>

        <div class="border-t border-separator pt-3">
          <p class="mb-2.5 text-label font-semibold text-ink">{t('ai.settings.imageSection')}</p>
          <div class="grid gap-3 sm:grid-cols-2">
            <label class="block">
              <span class="field-label">{t('ai.settings.imageModel')}</span>
              <input
                type="text"
                class="input font-mono text-label"
                placeholder="gpt-image-1"
                bind:value={draft.imageModel}
                disabled={!draft.enabled}
              />
            </label>
            <label class="block">
              <span class="field-label">{t('ai.settings.imageProtocol')}</span>
              <select
                class="input text-label"
                value={draft.imageProtocol}
                onchange={(e) => (draft.imageProtocol = e.currentTarget.value as ImageProtocol)}
                disabled={!draft.enabled}
              >
                <option value="auto">{t('ai.settings.protocolAuto')}</option>
                <option value="images">{t('ai.settings.protocolImages')}</option>
                <option value="chat">{t('ai.settings.protocolChat')}</option>
              </select>
            </label>
          </div>

          <details class="mt-2.5">
            <summary class="cursor-pointer text-caption text-ink-2 select-none">
              {t('ai.settings.imageBaseUrl')}
            </summary>
            <div class="mt-2 grid gap-2.5">
              <input
                type="url"
                class="input font-mono text-label"
                placeholder="https://api.siliconflow.cn/v1"
                bind:value={draft.imageBaseUrl}
                disabled={!draft.enabled}
              />
              <div class="flex gap-1.5">
                <input
                  type={showImgKey ? 'text' : 'password'}
                  class="input font-mono text-label"
                  autocomplete="off"
                  spellcheck="false"
                  placeholder={t('ai.settings.imageApiKey')}
                  bind:value={draft.imageApiKey}
                  disabled={!draft.enabled}
                />
                <button
                  type="button"
                  class="btn btn-secondary shrink-0 px-2.5"
                  aria-label={showImgKey ? 'Hide key' : 'Show key'}
                  disabled={!draft.enabled}
                  onclick={() => (showImgKey = !showImgKey)}
                >
                  {#if showImgKey}
                    <EyeOff size={15} strokeWidth={2} aria-hidden="true" />
                  {:else}
                    <Eye size={15} strokeWidth={2} aria-hidden="true" />
                  {/if}
                </button>
              </div>
            </div>
          </details>
        </div>
      </div>

      <p class="m-0 text-caption leading-relaxed text-ink-2">
        {t('ai.settings.privacy')}
      </p>
    </div>

    <div class="flex items-center justify-between gap-2 border-t border-separator px-5 py-3">
      <button type="button" class="btn btn-ghost text-danger" onclick={clear}>
        <Trash2 size={15} strokeWidth={2} aria-hidden="true" />
        {t('ai.settings.clear')}
      </button>
      <div class="flex items-center gap-2">
        <button type="button" class="btn btn-secondary" onclick={() => (open = false)}>
          {t('about.close')}
        </button>
        <button type="submit" class="btn btn-primary">
          {t('ai.settings.save')}
        </button>
      </div>
    </div>
  </form>
</dialog>

<style>
  .preset-btn {
    padding: 0.25rem 0.625rem;
    border-radius: var(--radius);
    border: 1px solid var(--color-border-separator);
    background: var(--color-bg-subtle);
    color: var(--color-text);
    font-size: var(--text-caption);
    font-weight: 600;
    transition-property: background-color, border-color;
    transition-duration: 150ms;
  }
  @media (hover: hover) {
    .preset-btn:hover {
      border-color: var(--color-border-control);
      background: var(--color-bg-panel);
    }
  }
</style>
