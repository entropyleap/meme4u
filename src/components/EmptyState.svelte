<script lang="ts">
  import { ClipboardPaste, ImageUp, LockKeyhole, Square } from '@lucide/svelte';
  import { editor } from '../lib/editor.svelte';
  import { i18n, modKey, t } from '../lib/i18n.svelte';
  import { pickImageFile, readClipboardImage } from '../lib/io/pick';
  import { notify } from '../lib/toast.svelte';

  let { dragging }: { dragging: boolean } = $props();

  const lines = $derived(
    i18n.locale === 'zh' ? ['把图片或 GIF', '拖进来'] : ['Drop an image', 'or GIF here'],
  );

  async function choose() {
    const file = await pickImageFile();
    if (file) await editor.open(file);
  }

  async function paste() {
    const result = await readClipboardImage();
    if (result === 'empty') notify('error.clipboardEmpty', undefined, 'error');
    else if (result === 'denied') notify('error.clipboardDenied', { mod: modKey }, 'error');
    else await editor.open(result);
  }
</script>

<section class="mx-auto flex min-h-full max-w-[40rem] flex-col items-center justify-center gap-8 px-4 py-10" aria-labelledby="empty-title">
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

  <div class="enter flex flex-col items-center gap-3 text-center" style:--delay="100ms">
    <h1 id="empty-title" class="sr-only">{t('empty.title')}</h1>
    <div class="flex flex-wrap items-center justify-center gap-3">
      <button type="button" class="btn btn-primary" disabled={editor.busy} onclick={choose}>
        <ImageUp size={16} strokeWidth={2.25} aria-hidden="true" />
        {t('empty.chooseFile')}
      </button>
      <button type="button" class="btn btn-secondary" disabled={editor.busy} onclick={paste}>
        <ClipboardPaste size={16} strokeWidth={2} aria-hidden="true" />
        {t('empty.paste')}
      </button>
      <button type="button" class="btn btn-secondary" onclick={() => editor.newBlank()}>
        <Square size={16} strokeWidth={2} aria-hidden="true" />
        {t('empty.blank')}
      </button>
    </div>
    <p class="text-label text-ink-2">{t('empty.hint', { mod: modKey })}</p>
  </div>

  <p class="enter flex items-center gap-1.5 text-label text-ink-2" style:--delay="200ms">
    <LockKeyhole size={14} strokeWidth={2} aria-hidden="true" />
    {t('empty.privacy')}
  </p>
</section>

<style>
  .sticker {
    inline-size: min(100%, 34rem);
    padding: 0.625rem;
    border-radius: var(--radius);
    background: #ffffff;
    box-shadow: var(--shadow-sticker);
    rotate: -2deg;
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
