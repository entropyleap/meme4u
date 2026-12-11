<script lang="ts">
  import { ExternalLink, X } from '@lucide/svelte';
  import { t } from '../lib/i18n.svelte';

  let { open = $bindable(false) }: { open: boolean } = $props();
  let dialog: HTMLDialogElement | undefined = $state();

  $effect(() => {
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  });

  const FLUENT_EMOJI_MIT = `MIT License

Copyright (c) Microsoft Corporation.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.`;
</script>

<dialog
  bind:this={dialog}
  class="sheet m-auto w-[min(34rem,calc(100%-2rem))] rounded-2xl border border-separator bg-panel p-0 text-ink shadow-[var(--shadow-raised)]"
  aria-labelledby="about-title"
  onclose={() => (open = false)}
  onclick={(event) => {
    if (event.target === dialog) open = false;
  }}
>
  <div class="flex max-h-[85dvh] flex-col gap-4 overflow-y-auto overscroll-contain p-5">
    <div class="flex items-center justify-between gap-2">
      <h2 id="about-title" class="m-0 text-base font-semibold">{t('about.title')}</h2>
      <button type="button" class="icon-btn -me-2" aria-label={t('about.close')} onclick={() => (open = false)}>
        <X size={18} strokeWidth={2} aria-hidden="true" />
      </button>
    </div>

    <p class="m-0 text-ink">{t('about.summary')}</p>

    <div>
      <a
        href="https://github.com/entropyleap/meme4u"
        target="_blank"
        rel="noopener noreferrer"
        class="btn btn-secondary min-h-8 text-label no-underline"
      >
        <ExternalLink size={14} strokeWidth={2} aria-hidden="true" />
        {t('about.repo')}
      </a>
    </div>

    <section class="flex flex-col gap-2 border-t border-separator pt-3">
      <h3 class="m-0 text-label font-semibold text-ink">{t('about.licenses')}</h3>
      <ul class="m-0 flex flex-col gap-1.5 ps-4 text-label text-ink-2">
        <li>{t('about.licenseMeme4u')}</li>
        <li>{t('about.licenseEmoji')}</li>
        <li>{t('about.licenseFonts')}</li>
        <li>{t('about.licenseLibs')}</li>
      </ul>
      <details class="mt-1 rounded-lg border border-separator bg-subtle p-2.5 text-caption text-ink-2">
        <summary class="cursor-pointer font-semibold text-ink">{t('about.licenseEmoji')}</summary>
        <pre class="mt-2 mb-0 overflow-x-auto whitespace-pre-wrap font-mono text-[0.6875rem] leading-relaxed">{FLUENT_EMOJI_MIT}</pre>
      </details>
    </section>
  </div>
</dialog>
