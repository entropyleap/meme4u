<script lang="ts">
  import { onDestroy } from 'svelte';
  import { ai } from '../lib/ai.svelte';
  import { i18n } from '../lib/i18n.svelte';
  import { loadTurnstileScript, type TurnstileApi } from '../lib/turnstile';

  let container = $state<HTMLElement | undefined>();
  let api: TurnstileApi | null = null;
  let widgetId: string | undefined;
  let renderedResetCount = 0;

  const active = $derived(ai.humanCheck === 'required' && Boolean(ai.status?.turnstileSiteKey));

  $effect(() => {
    void ai.ensureStatus();
  });

  $effect(() => {
    if (!active || !container) return;
    const siteKey = ai.status?.turnstileSiteKey;
    const language = i18n.locale === 'zh' ? 'zh-cn' : 'en';
    const resetCount = ai.humanResetCount;
    if (!siteKey) return;
    let cancelled = false;
    void loadTurnstileScript()
      .then((loaded) => {
        if (cancelled || !container) return;
        api = loaded;
        if (widgetId !== undefined && renderedResetCount === resetCount) return;
        if (widgetId !== undefined) {
          loaded.remove?.(widgetId);
          widgetId = undefined;
        }
        container.innerHTML = '';
        renderedResetCount = resetCount;
        widgetId = loaded.render(container, {
          sitekey: siteKey,
          theme: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
          size: 'flexible',
          appearance: 'interaction-only',
          language,
          callback: (token) => ai.setHumanToken(token),
          'expired-callback': () => ai.setHumanToken(null),
          'error-callback': () => ai.failHumanCheck(),
          'timeout-callback': () => ai.failHumanCheck(),
          'unsupported-callback': () => ai.failHumanCheck(),
        });
      })
      .catch(() => ai.failHumanCheck());
    return () => {
      cancelled = true;
    };
  });

  $effect(() => {
    if (!active && widgetId !== undefined && api) {
      api.remove?.(widgetId);
      widgetId = undefined;
      if (container) container.innerHTML = '';
    }
  });

  onDestroy(() => {
    if (widgetId !== undefined) api?.remove?.(widgetId);
  });
</script>

<!-- Invisible unless Cloudflare needs an interactive challenge; then it floats above the page. -->
<div bind:this={container} class="fixed right-3 bottom-3 z-[60] w-[min(20rem,calc(100vw-1.5rem))]" aria-live="polite"></div>
