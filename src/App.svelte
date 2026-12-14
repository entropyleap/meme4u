<script lang="ts">
  import { onMount, type Component } from 'svelte';
  import EmptyState from './components/EmptyState.svelte';
  import HumanCheck from './components/HumanCheck.svelte';
  import Toasts from './components/Toasts.svelte';
  import TopBar from './components/TopBar.svelte';
  import { editor } from './lib/editor.svelte';
  import { applyLocaleDocument, i18n } from './lib/i18n.svelte';
  import { consumeHandoffMedia } from './lib/io/handoff';
  import { hasFiles, imageFileFrom } from './lib/io/import';
  import { isEditableTarget, shortcutFor } from './lib/shortcuts';
  import { watchSystemTheme } from './lib/theme.svelte';
  import { notify } from './lib/toast.svelte';

  type EditorWorkspaceComponent = Component<
    { dragging: boolean; exportOpen?: boolean; aboutOpen: boolean; onopensettings: () => void },
    Record<string, never>,
    'exportOpen'
  >;
  type AboutDialogComponent = Component<{ open: boolean }, Record<string, never>, 'open'>;
  type AiSettingsDialogComponent = Component<{ open: boolean }, Record<string, never>, 'open'>;

  let exportOpen = $state(false);
  let aboutOpen = $state(false);
  let aiSettingsOpen = $state(false);
  let dragDepth = $state(0);
  let EditorWorkspace = $state<EditorWorkspaceComponent | null>(null);
  let AboutDialog = $state<AboutDialogComponent | null>(null);
  let AiSettingsDialog = $state<AiSettingsDialogComponent | null>(null);
  const dragging = $derived(dragDepth > 0);

  let editorLoadPromise: Promise<void> | null = null;
  function loadEditorWorkspace() {
    if (EditorWorkspace) return Promise.resolve();
    if (!editorLoadPromise) {
      editorLoadPromise = import('./components/EditorWorkspace.svelte')
        .then((mod) => {
          EditorWorkspace = mod.default;
        })
        .catch(() => {
          editorLoadPromise = null;
        });
    }
    return editorLoadPromise;
  }

  let aboutLoadPromise: Promise<void> | null = null;
  function loadAboutDialog() {
    if (AboutDialog) return Promise.resolve();
    if (!aboutLoadPromise) {
      aboutLoadPromise = import('./components/AboutDialog.svelte')
        .then((mod) => {
          AboutDialog = mod.default;
        })
        .catch(() => {
          aboutLoadPromise = null;
        });
    }
    return aboutLoadPromise;
  }

  let aiSettingsLoadPromise: Promise<void> | null = null;
  function loadAiSettingsDialog() {
    if (AiSettingsDialog) return Promise.resolve();
    if (!aiSettingsLoadPromise) {
      aiSettingsLoadPromise = import('./components/AiSettingsDialog.svelte')
        .then((mod) => {
          AiSettingsDialog = mod.default;
        })
        .catch(() => {
          aiSettingsLoadPromise = null;
        });
    }
    return aiSettingsLoadPromise;
  }

  $effect(() => {
    void i18n.locale;
    applyLocaleDocument();
  });

  $effect(() => watchSystemTheme());

  $effect(() => {
    if (editor.doc || editor.pendingGifBudget) {
      void loadEditorWorkspace();
    }
  });

  $effect(() => {
    if (aboutOpen) {
      void loadAboutDialog();
    }
  });

  $effect(() => {
    if (aiSettingsOpen) {
      void loadAiSettingsDialog();
    }
  });

  onMount(() => {
    void consumeHandoffMedia().then((file) => {
      if (file) {
        void loadEditorWorkspace();
        void editor.open(file);
      }
    });

    // Only warm the editor chunk well AFTER window.load so it never keeps the tab spinner spinning.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const armWarmup = () => {
      timer = setTimeout(() => {
        void loadEditorWorkspace();
      }, 2500);
    };
    if (document.readyState === 'complete') armWarmup();
    else window.addEventListener('load', armWarmup, { once: true });
    return () => {
      window.removeEventListener('load', armWarmup);
      if (timer !== undefined) clearTimeout(timer);
    };
  });

  async function openOrAdd(file: File) {
    if (editor.doc) await editor.addImageFile(file);
    else await editor.open(file);
  }

  function onKeydown(event: KeyboardEvent) {
    if (event.defaultPrevented || exportOpen || aboutOpen || aiSettingsOpen || editor.pendingGifBudget || isEditableTarget(event.target)) return;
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
    if (exportOpen || aboutOpen || aiSettingsOpen || isEditableTarget(event.target)) return;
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
  <TopBar onexport={() => (exportOpen = true)} onabout={() => (aboutOpen = true)} onaisettings={() => (aiSettingsOpen = true)} />
  {#if editor.doc}
    {#if EditorWorkspace}
      <EditorWorkspace {dragging} bind:exportOpen aboutOpen={aboutOpen || aiSettingsOpen} onopensettings={() => (aiSettingsOpen = true)} />
    {:else}
      <main class="grid min-h-0 min-w-0 place-items-center">
        <span class="size-7 animate-spin rounded-full border-2 border-separator border-t-ink" aria-hidden="true"></span>
      </main>
    {/if}
  {:else}
    <main class="min-h-0 min-w-0 overflow-y-auto">
      <EmptyState {dragging} onopensettings={() => (aiSettingsOpen = true)} />
    </main>
    {#if EditorWorkspace && editor.pendingGifBudget}
      <EditorWorkspace {dragging} bind:exportOpen aboutOpen={aboutOpen || aiSettingsOpen} onopensettings={() => (aiSettingsOpen = true)} />
    {/if}
  {/if}
</div>

{#if AboutDialog}
  <AboutDialog bind:open={aboutOpen} />
{/if}
{#if AiSettingsDialog}
  <AiSettingsDialog bind:open={aiSettingsOpen} />
{/if}
<HumanCheck />
<Toasts />
