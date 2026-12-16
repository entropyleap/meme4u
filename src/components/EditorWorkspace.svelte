<script lang="ts">
  import AddPanel from './AddPanel.svelte';
  import ExportDialog from './ExportDialog.svelte';
  import GifBudgetDialog from './GifBudgetDialog.svelte';
  import GifTimeline from './GifTimeline.svelte';
  import Inspector from './Inspector.svelte';
  import LayerList from './LayerList.svelte';
  import Workspace from './Workspace.svelte';
  import { editor } from '../lib/editor.svelte';
  import { t } from '../lib/i18n.svelte';

  let {
    dragging,
    exportOpen = $bindable(false),
    aboutOpen,
    onopensettings,
  }: { dragging: boolean; exportOpen?: boolean; aboutOpen: boolean; onopensettings: () => void } = $props();
</script>

{#if editor.doc}
  <main
    class="grid min-h-0 min-w-0 grid-cols-1 grid-rows-[minmax(20rem,1fr)_auto] overflow-y-auto lg:grid-cols-[16.5rem_minmax(0,1fr)_18.5rem] lg:grid-rows-1 lg:overflow-hidden"
  >
    <aside
      class="sidebar-scroll order-2 min-w-0 border-t border-separator bg-panel lg:order-none lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain lg:border-t-0 lg:border-e"
      aria-label={t('add.heading')}
    >
      <AddPanel {onopensettings} />
    </aside>
    <div class="flex min-h-0 min-w-0 flex-col">
      <div class="relative min-h-[20rem] flex-1 lg:min-h-0">
        <Workspace {dragging} />
      </div>
      <GifTimeline paused={exportOpen || aboutOpen} />
    </div>
    <aside
      class="sidebar-scroll order-3 flex min-w-0 flex-col border-t border-separator bg-panel lg:overflow-y-auto lg:overscroll-contain lg:border-t-0 lg:border-s"
      aria-label={t('inspector.canvas')}
    >
      <Inspector />
      <LayerList />
    </aside>
  </main>
{/if}

<ExportDialog bind:open={exportOpen} />
<GifBudgetDialog />
