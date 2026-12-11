<script lang="ts">
  import { AlertTriangle, X } from '@lucide/svelte';
  import { editor } from '../lib/editor.svelte';
  import { t } from '../lib/i18n.svelte';

  let dialog: HTMLDialogElement | undefined = $state();
  const pending = $derived(editor.pendingGifBudget);

  $effect(() => {
    if (!dialog) return;
    if (pending && !dialog.open) dialog.showModal();
    else if (!pending && dialog.open) dialog.close();
  });
</script>

<dialog
  bind:this={dialog}
  class="sheet m-auto w-[min(30rem,calc(100%-2rem))] rounded-2xl border border-separator bg-panel p-0 text-ink shadow-[var(--shadow-raised)]"
  aria-labelledby="gif-budget-title"
  onclose={() => editor.cancelPendingGif()}
  onclick={(event) => {
    if (event.target === dialog) editor.cancelPendingGif();
  }}
>
  {#if pending}
    <div class="flex flex-col gap-4 p-5">
      <div class="flex items-center justify-between gap-2">
        <h2 id="gif-budget-title" class="m-0 flex items-center gap-2 text-base font-semibold">
          <AlertTriangle size={18} strokeWidth={2} class="shrink-0 text-danger" aria-hidden="true" />
          {t('gif.budgetTitle')}
        </h2>
        <button type="button" class="icon-btn -me-2" aria-label={t('gif.budgetCancel')} onclick={() => editor.cancelPendingGif()}>
          <X size={18} strokeWidth={2} aria-hidden="true" />
        </button>
      </div>

      <p class="m-0 text-ink">
        {t('gif.budgetDesc', {
          width: pending.info.width,
          height: pending.info.height,
          frames: pending.info.frameCount,
          mb: Math.round(pending.info.estimatedBytes / (1024 * 1024)),
        })}
      </p>

      <p class="m-0 rounded-lg bg-subtle px-3 py-2 text-label text-ink tabular-nums">
        {t('gif.budgetPlan', {
          width: pending.plan.targetWidth,
          height: pending.plan.targetHeight,
          frames: pending.plan.keptFrames,
        })}
      </p>

      <div class="flex justify-end gap-2 pt-1">
        <button type="button" class="btn btn-secondary" onclick={() => editor.cancelPendingGif()}>
          {t('gif.budgetCancel')}
        </button>
        <button type="button" class="btn btn-primary" onclick={() => editor.confirmPendingGif()}>
          {t('gif.budgetConfirm')}
        </button>
      </div>
    </div>
  {/if}
</dialog>
