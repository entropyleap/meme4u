<script lang="ts">
  import { CircleAlert, X } from '@lucide/svelte';
  import { t } from '../lib/i18n.svelte';
  import { dismissToast, toasts } from '../lib/toast.svelte';
</script>

<div class="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex flex-col items-center gap-2 px-4" role="status" aria-live="polite">
  {#each toasts.items as toast (toast.id)}
    <div
      class="toast pointer-events-auto flex max-w-[36rem] items-start gap-2 rounded-xl bg-ink px-3.5 py-2.5 text-panel shadow-[var(--shadow-raised)]"
      role={toast.tone === 'error' ? 'alert' : undefined}
    >
      {#if toast.tone === 'error'}
        <CircleAlert size={18} strokeWidth={2} class="mt-px shrink-0" aria-hidden="true" />
      {/if}
      <p class="m-0 text-ui text-pretty">{t(toast.key, toast.params)}</p>
      <button
        type="button"
        class="icon-btn sm -my-1 -me-1.5 shrink-0 text-panel"
        aria-label={t('action.dismiss')}
        onclick={() => dismissToast(toast.id)}
      >
        <X size={16} strokeWidth={2} aria-hidden="true" />
      </button>
    </div>
  {/each}
</div>

<style>
  .toast {
    animation: toast-in 250ms ease-out both;
  }
  @keyframes toast-in {
    from {
      opacity: 0;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    @keyframes toast-in {
      from {
        opacity: 0;
        translate: 0 8px;
      }
    }
  }
  @media (hover: hover) {
    .toast :global(.icon-btn:hover) {
      background: color-mix(in oklab, var(--color-bg-panel) 18%, transparent);
    }
  }
</style>
