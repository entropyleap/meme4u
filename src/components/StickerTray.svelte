<script lang="ts">
  import { Search, Smile, Sticker, Trash2, Upload } from '@lucide/svelte';
  import { onDestroy } from 'svelte';
  import { editor } from '../lib/editor.svelte';
  import { t } from '../lib/i18n.svelte';
  import { ImportError } from '../lib/io/import';
  import { pickImageFile } from '../lib/io/pick';
  import { CATEGORY_KEYS, emojiLabel, emojiUrl, filterEmoji, loadEmojiCatalog, type EmojiCatalog } from '../lib/stickers/emoji';
  import {
    deleteSticker,
    listStickers,
    MAX_STICKER_COUNT,
    saveSticker,
    StickerError,
    type StickerRecord,
  } from '../lib/stickers/store';
  import { notify } from '../lib/toast.svelte';

  const PAGE_SIZE = 60;

  let tab = $state<'emoji' | 'stickers'>('emoji');
  let catalog = $state<EmojiCatalog | null>(null);
  let catalogError = $state(false);
  let query = $state('');
  let category = $state<number | null>(0);
  let visibleCount = $state(PAGE_SIZE);

  let stickers = $state<StickerRecord[]>([]);
  let stickerUrls = $state<Record<string, string>>({});
  let uploading = $state(false);

  const filtered = $derived(catalog ? filterEmoji(catalog.items, query, query.trim() ? null : category) : []);
  const shown = $derived(filtered.slice(0, visibleCount));

  $effect(() => {
    void query;
    void category;
    visibleCount = PAGE_SIZE;
  });

  $effect(() => {
    if (tab !== 'emoji' || catalog || catalogError) return;
    void loadEmojiCatalog()
      .then((data) => {
        catalog = data;
      })
      .catch(() => {
        catalogError = true;
      });
  });

  $effect(() => {
    void refreshStickers();
  });

  async function refreshStickers() {
    const rows = await listStickers();
    const keep = new Set(rows.map((r) => r.id));
    const nextUrls: Record<string, string> = {};
    for (const [id, url] of Object.entries(stickerUrls)) {
      if (keep.has(id)) nextUrls[id] = url;
      else URL.revokeObjectURL(url);
    }
    for (const row of rows) {
      nextUrls[row.id] ??= URL.createObjectURL(row.blob);
    }
    stickerUrls = nextUrls;
    stickers = rows;
  }

  onDestroy(() => {
    for (const url of Object.values(stickerUrls)) URL.revokeObjectURL(url);
  });

  function showStickerError(error: unknown) {
    if (error instanceof StickerError) {
      if (error.code === 'countLimit') notify('stickers.countLimit', { max: MAX_STICKER_COUNT }, 'error');
      else if (error.code === 'sizeLimit') notify('stickers.sizeLimit', undefined, 'error');
      else if (error.code === 'totalLimit') notify('stickers.totalLimit', undefined, 'error');
      else notify('stickers.storageFailed', undefined, 'error');
      return;
    }
    if (error instanceof ImportError) {
      if (error.code === 'unsupported') notify('error.unsupported', undefined, 'error');
      else if (error.code === 'tooLarge') notify('error.tooLarge', undefined, 'error');
      else notify('error.decodeFailed', undefined, 'error');
      return;
    }
    notify('stickers.storageFailed', undefined, 'error');
  }

  async function uploadSticker() {
    const file = await pickImageFile();
    if (!file) return;
    uploading = true;
    try {
      const saved = await saveSticker(file);
      await refreshStickers();
      notify('stickers.saved');
      await editor.addImageFile(saved.blob, saved.name);
    } catch (error) {
      showStickerError(error);
    } finally {
      uploading = false;
    }
  }

  async function removeSticker(id: string) {
    try {
      await deleteSticker(id);
      await refreshStickers();
    } catch (error) {
      showStickerError(error);
    }
  }

  let emojiTabEl: HTMLButtonElement | undefined = $state();
  let stickersTabEl: HTMLButtonElement | undefined = $state();
  let sentinel: HTMLDivElement | undefined = $state();

  $effect(() => {
    const el = sentinel;
    if (!el || tab !== 'emoji' || visibleCount >= filtered.length) return;
    if (typeof IntersectionObserver === 'undefined') return;
    const root = el.closest('aside, main');
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          visibleCount += PAGE_SIZE;
        }
      },
      { root, rootMargin: '280px 0px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  });

  function onTabKeydown(event: KeyboardEvent) {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight' || event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      event.stopPropagation();
      const next =
        event.key === 'Home'
          ? 'emoji'
          : event.key === 'End'
            ? 'stickers'
            : tab === 'emoji'
              ? 'stickers'
              : 'emoji';
      tab = next;
      (next === 'emoji' ? emojiTabEl : stickersTabEl)?.focus();
    }
  }
</script>

<section class="flex min-h-0 flex-1 flex-col gap-2.5" aria-label={t('tray.emoji')}>
  <div class="tabs" role="tablist" aria-label={t('tray.emoji')}>
    <button
      bind:this={emojiTabEl}
      id="tray-tab-emoji"
      type="button"
      role="tab"
      class="tab"
      aria-selected={tab === 'emoji'}
      aria-controls="tray-panel-emoji"
      tabindex={tab === 'emoji' ? 0 : -1}
      onkeydown={onTabKeydown}
      onclick={() => (tab = 'emoji')}
    >
      <Smile size={15} strokeWidth={2} aria-hidden="true" />
      {t('tray.emoji')}
    </button>
    <button
      bind:this={stickersTabEl}
      id="tray-tab-stickers"
      type="button"
      role="tab"
      class="tab"
      aria-selected={tab === 'stickers'}
      aria-controls="tray-panel-stickers"
      tabindex={tab === 'stickers' ? 0 : -1}
      onkeydown={onTabKeydown}
      onclick={() => (tab = 'stickers')}
    >
      <Sticker size={15} strokeWidth={2} aria-hidden="true" />
      {t('tray.stickers')}
    </button>
  </div>

  {#if tab === 'emoji'}
    <div id="tray-panel-emoji" role="tabpanel" aria-labelledby="tray-tab-emoji" class="flex min-h-0 flex-1 flex-col gap-2.5">
    <div class="relative">
      <Search size={14} strokeWidth={2} class="pointer-events-none absolute start-2.5 top-1/2 -translate-y-1/2 text-ink-2" aria-hidden="true" />
      <input
        type="search"
        class="input ps-8 text-label"
        placeholder={t('emoji.search')}
        aria-label={t('emoji.search')}
        bind:value={query}
      />
    </div>

    {#if !query.trim()}
      <div class="cats flex flex-wrap gap-1" role="group" aria-label={t('tray.emoji')}>
        {#each CATEGORY_KEYS as key, idx (key)}
          <button
            type="button"
            class="cat"
            aria-pressed={category === idx}
            onclick={() => (category = idx)}
          >
            {t(key)}
          </button>
        {/each}
        <button type="button" class="cat" aria-pressed={category === null} onclick={() => (category = null)}>
          {t('emoji.cat.all')}
        </button>
      </div>
    {/if}

    <div class="tray-body min-h-32">
      {#if catalogError}
        <p class="m-0 py-6 text-center text-label text-danger">{t('emoji.failed')}</p>
      {:else if !catalog}
        <p class="m-0 py-6 text-center text-label text-ink-2">{t('emoji.loading')}</p>
      {:else if shown.length === 0}
        <p class="m-0 py-6 text-center text-label text-ink-2">{t('emoji.empty')}</p>
      {:else}
        <div class="grid grid-cols-5 gap-1">
          {#each shown as item (item.id)}
            <button
              type="button"
              class="emoji-btn"
              title={emojiLabel(item.id)}
              aria-label={emojiLabel(item.id)}
              onclick={() => editor.addEmoji(item.id)}
            >
              <img
                src={emojiUrl(item.id)}
                alt=""
                width="32"
                height="32"
                loading="lazy"
                decoding="async"
                class="emoji-icon pointer-events-none size-7 object-contain"
              />
            </button>
          {/each}
        </div>
        {#if visibleCount < filtered.length}
          <div bind:this={sentinel} class="h-2 w-full" aria-hidden="true"></div>
        {/if}
      {/if}
    </div>
    </div>
  {:else}
    <div id="tray-panel-stickers" role="tabpanel" aria-labelledby="tray-tab-stickers" class="flex min-h-0 flex-1 flex-col gap-2.5">
    <div class="flex items-center justify-between gap-2">
      <button type="button" class="btn btn-secondary min-h-8 flex-1 text-label" disabled={uploading} onclick={uploadSticker}>
        <Upload size={14} strokeWidth={2} aria-hidden="true" />
        {t('stickers.upload')}
      </button>
      <span class="text-caption text-ink-2 tabular-nums">
        {t('stickers.count', { count: stickers.length, max: MAX_STICKER_COUNT })}
      </span>
    </div>

    <div class="tray-body min-h-32">
      {#if stickers.length === 0}
        <p class="m-0 py-6 text-center text-label text-ink-2">{t('stickers.empty')}</p>
      {:else}
        <div class="grid grid-cols-3 gap-2">
          {#each stickers as item (item.id)}
            <div class="sticker-card group relative">
              <button
                type="button"
                class="sticker-pick"
                title={item.name}
                aria-label={item.name}
                onclick={() => editor.addImageFile(item.blob, item.name)}
              >
                {#if stickerUrls[item.id]}
                  <img src={stickerUrls[item.id]} alt={item.name} class="size-14 object-contain drop-shadow-[0_1px_1px_rgba(0,0,0,0.22)]" />
                {/if}
              </button>
              <button
                type="button"
                class="sticker-del"
                aria-label={t('stickers.delete', { name: item.name })}
                title={t('stickers.delete', { name: item.name })}
                onclick={() => removeSticker(item.id)}
              >
                <Trash2 size={12} strokeWidth={2.2} aria-hidden="true" />
              </button>
            </div>
          {/each}
        </div>
      {/if}
    </div>
    </div>
  {/if}
</section>

<style>
  .tabs {
    display: grid;
    grid-template-columns: 1fr 1fr;
    padding: 0.1875rem;
    border-radius: var(--radius);
    background: var(--color-bg-subtle);
    gap: 0.1875rem;
  }
  .tab {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.375rem;
    min-block-size: 1.875rem;
    border-radius: var(--radius);
    border: 1px solid transparent;
    font-size: var(--text-label);
    font-weight: 600;
    color: var(--color-text-secondary);
    transition-property: background-color, color;
    transition-duration: 150ms;
    transition-timing-function: ease-out;
  }
  .tab[aria-selected='true'] {
    background: var(--color-bg-panel);
    color: var(--color-text);
    box-shadow: 0 0 0 1px var(--color-border-control);
  }
  .cat {
    flex-shrink: 0;
    padding: 0.1875rem 0.5rem;
    border-radius: var(--radius);
    border: 1px solid var(--color-border-separator);
    background: var(--color-bg-panel);
    color: var(--color-text-secondary);
    font-size: var(--text-caption);
    font-weight: 600;
    white-space: nowrap;
  }
  .cat[aria-pressed='true'] {
    background: var(--color-text);
    color: var(--color-bg-panel);
    border-color: var(--color-text);
  }
  .emoji-btn {
    display: grid;
    place-items: center;
    aspect-ratio: 1;
    border-radius: var(--radius);
    overflow: hidden;
    contain: layout style paint;
    content-visibility: auto;
    contain-intrinsic-size: 40px 40px;
    transition: background-color 120ms ease-out;
  }
  .emoji-icon {
    transition: transform 120ms ease-out;
  }
  .emoji-btn:active .emoji-icon {
    transform: scale(0.92);
  }
  @media (hover: hover) {
    .emoji-btn:hover {
      background: var(--color-bg-subtle);
    }
  }
  @media (hover: hover) and (prefers-reduced-motion: no-preference) {
    .emoji-btn:hover .emoji-icon {
      transform: scale(1.1);
    }
  }
  .sticker-card {
    aspect-ratio: 1;
    border-radius: var(--radius);
    border: 1px solid var(--color-border-separator);
    background-color: var(--color-bg-subtle);
    background-image: conic-gradient(var(--color-bg-desk) 25%, transparent 0 50%, var(--color-bg-desk) 0 75%, transparent 0);
    background-size: 10px 10px;
    overflow: hidden;
  }
  .sticker-pick {
    display: grid;
    place-items: center;
    inline-size: 100%;
    block-size: 100%;
    padding: 0.25rem;
    transition-property: scale;
    transition-duration: 150ms;
    transition-timing-function: ease-out;
  }
  .sticker-pick:active {
    scale: 0.96;
  }
  .sticker-del {
    position: absolute;
    top: 0.25rem;
    inset-inline-end: 0.25rem;
    display: grid;
    place-items: center;
    inline-size: 1.5rem;
    block-size: 1.5rem;
    border-radius: var(--radius);
    border: 1px solid var(--color-border-control);
    background: var(--color-bg-panel);
    color: var(--color-status-danger);
    opacity: 0.92;
  }
  @media (hover: hover) {
    .sticker-del {
      opacity: 0;
    }
    .sticker-card:hover .sticker-del,
    .sticker-card:focus-within .sticker-del {
      opacity: 1;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .emoji-btn:hover .emoji-icon {
      transform: none;
    }
  }
</style>
