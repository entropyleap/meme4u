<script lang="ts">
  import { onMount } from 'svelte';
  import AboutDialog from './components/AboutDialog.svelte';
  import AddPanel from './components/AddPanel.svelte';
  import EmptyState from './components/EmptyState.svelte';
  import ExportDialog from './components/ExportDialog.svelte';
  import GifBudgetDialog from './components/GifBudgetDialog.svelte';
  import GifTimeline from './components/GifTimeline.svelte';
  import Inspector from './components/Inspector.svelte';
  import LayerList from './components/LayerList.svelte';
  import Toasts from './components/Toasts.svelte';
  import TopBar from './components/TopBar.svelte';
  import Workspace from './components/Workspace.svelte';
  import { editor } from './lib/editor.svelte';
  import { applyLocaleDocument, i18n, t } from './lib/i18n.svelte';
  import { consumeHandoffMedia } from './lib/io/handoff';
  import { hasFiles, imageFileFrom } from './lib/io/import';
  import { isEditableTarget, shortcutFor } from './lib/shortcuts';
  import { watchSystemTheme } from './lib/theme.svelte';
  import { notify } from './lib/toast.svelte';

  let exportOpen = $state(false);
  let aboutOpen = $state(false);
  let dragDepth = $state(0);
  const dragging = $derived(dragDepth > 0);

  $effect(() => {
    void i18n.locale;
    applyLocaleDocument();
  });

  $effect(() => watchSystemTheme());

  onMount(() => {
    void consumeHandoffMedia().then((file) => {
      if (file) void editor.open(file);
    });
  });

  async function openOrAdd(file: File) {
    if (editor.doc) await editor.addImageFile(file);
    else await editor.open(file);
  }

  function onKeydown(event: KeyboardEvent) {
    if (event.defaultPrevented || exportOpen || aboutOpen || editor.pendingGifBudget || isEditableTarget(event.target)) return;
    if (event.key === ' ' && editor.isAnimated && !(event.target instanceof HTMLButtonElement)) {
      editor.togglePlay();
      event.preventDefault();
      return;
    }
    const action = shortcutFor(event);
    if (!action || !editor.doc) return;
    if (action.type === 'undo') editor.undo();
    else if (action.type === 'redo') editor.redo();
    else if (action.type === 'deselect') {
      if (!editor.selectedId) return;
      editor.select(null);
    } else {
      if (!editor.selected) return;
      if (action.type === 'delete') editor.remove();
      else if (action.type === 'duplicate') editor.duplicate();
      else editor.nudge(action.dx, action.dy);
    }
    event.preventDefault();
  }

  function onPaste(event: ClipboardEvent) {
    if (exportOpen || aboutOpen || isEditableTarget(event.target)) return;
    const file = imageFileFrom(event.clipboardData);
    if (!file) return;
    event.preventDefault();
    void openOrAdd(file);
  }

  function onDragEnter(event: DragEvent) {
    if (!hasFiles(event.dataTransfer)) return;
    event.preventDefault();
    dragDepth++;
  }

  function onDragOver(event: DragEvent) {
    if (!hasFiles(event.dataTransfer)) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
  }

  function onDragLeave(event: DragEvent) {
    if (!hasFiles(event.dataTransfer)) return;
    dragDepth = Math.max(0, dragDepth - 1);
  }

  function onDrop(event: DragEvent) {
    if (!hasFiles(event.dataTransfer)) return;
    event.preventDefault();
    dragDepth = 0;
    const file = imageFileFrom(event.dataTransfer);
    if (file) void openOrAdd(file);
    else if ((event.dataTransfer?.files.length ?? 0) > 0) notify('error.unsupported', undefined, 'error');
  }

  function onBeforeUnload(event: BeforeUnloadEvent) {
    if (editor.doc && editor.dirty) event.preventDefault();
  }
</script>

<svelte:window
  onkeydown={onKeydown}
  onpaste={onPaste}
  ondragenter={onDragEnter}
  ondragover={onDragOver}
  ondragleave={onDragLeave}
  ondrop={onDrop}
  ondragend={() => (dragDepth = 0)}
  onbeforeunload={onBeforeUnload}
/>

<div class="grid h-dvh grid-rows-[auto_minmax(0,1fr)] overflow-x-hidden">
  <TopBar onexport={() => (exportOpen = true)} onabout={() => (aboutOpen = true)} />
  {#if editor.doc}
    <main
      class="grid min-h-0 min-w-0 grid-cols-1 grid-rows-[minmax(20rem,1fr)_auto] overflow-y-auto lg:grid-cols-[16.5rem_minmax(0,1fr)_18.5rem] lg:grid-rows-1 lg:overflow-hidden"
    >
      <aside
        class="order-2 min-w-0 border-t border-separator bg-panel lg:order-none lg:min-h-0 lg:overflow-hidden lg:border-t-0 lg:border-e"
        aria-label={t('add.heading')}
      >
        <AddPanel />
      </aside>
      <div class="flex min-h-0 min-w-0 flex-col">
        <div class="relative min-h-[20rem] flex-1 lg:min-h-0">
          <Workspace {dragging} />
        </div>
        <GifTimeline paused={exportOpen || aboutOpen} />
      </div>
      <aside
        class="order-3 flex min-w-0 flex-col border-t border-separator bg-panel lg:overflow-y-auto lg:overscroll-contain lg:border-t-0 lg:border-s"
        aria-label={t('inspector.canvas')}
      >
        <Inspector />
        <LayerList />
      </aside>
    </main>
  {:else}
    <main class="min-h-0 min-w-0 overflow-y-auto">
      <EmptyState {dragging} />
    </main>
  {/if}
</div>

<ExportDialog bind:open={exportOpen} />
<AboutDialog bind:open={aboutOpen} />
<GifBudgetDialog />
<Toasts />
