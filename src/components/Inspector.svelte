<script lang="ts">
  import { AlignCenter, AlignLeft, AlignRight, ArrowDown, ArrowUp, Copy, ImageUp, Trash2 } from '@lucide/svelte';
  import { tick } from 'svelte';
  import { editor } from '../lib/editor.svelte';
  import { FONT_IDS, FONTS } from '../lib/fonts';
  import { i18n, t } from '../lib/i18n.svelte';
  import { pickImageFile } from '../lib/io/pick';
  import type { FontId, ImageLayer, TextAlign, TextLayer } from '../lib/model/types';
  import ColorField from './ui/ColorField.svelte';
  import NumberField from './ui/NumberField.svelte';

  const layer = $derived(editor.selected);
  const doc = $derived(editor.doc);
  const index = $derived(layer && doc ? doc.layers.findIndex((item) => item.id === layer.id) : -1);
  let textarea: HTMLTextAreaElement | undefined = $state();

  $effect(() => {
    if (!editor.focusTextRequest) return;
    void tick().then(() => {
      textarea?.focus();
      textarea?.select();
    });
  });

  const text = (patch: Partial<TextLayer>, key?: string) => layer && editor.updateLayer<TextLayer>(layer.id, patch, key);
  const image = (patch: Partial<ImageLayer>) => layer && editor.updateLayer<ImageLayer>(layer.id, patch);

  const aligns: { value: TextAlign; label: 'align.left' | 'align.center' | 'align.right' }[] = [
    { value: 'left', label: 'align.left' },
    { value: 'center', label: 'align.center' },
    { value: 'right', label: 'align.right' },
  ];

  async function replaceBackground() {
    const file = await pickImageFile();
    if (file) await editor.replaceBackground(file);
  }
</script>

<section class="flex flex-col gap-4 p-4" aria-labelledby="inspector-heading">
  <div class="flex min-h-7 items-center justify-between gap-2">
    <h2 id="inspector-heading" class="panel-heading">
      {layer ? (layer.type === 'text' ? t('inspector.text') : t('inspector.image')) : t('inspector.canvas')}
    </h2>
    {#if layer && doc}
      <div class="flex items-center">
        <button type="button" class="icon-btn sm" aria-label={t('layer.forward')} title={t('layer.forward')} disabled={index >= doc.layers.length - 1} onclick={() => editor.reorder(layer.id, 1)}>
          <ArrowUp size={15} strokeWidth={2} aria-hidden="true" />
        </button>
        <button type="button" class="icon-btn sm" aria-label={t('layer.backward')} title={t('layer.backward')} disabled={index <= 0} onclick={() => editor.reorder(layer.id, -1)}>
          <ArrowDown size={15} strokeWidth={2} aria-hidden="true" />
        </button>
        <button type="button" class="icon-btn sm" aria-label={t('layer.duplicate')} title={t('layer.duplicate')} onclick={() => editor.duplicate(layer.id)}>
          <Copy size={15} strokeWidth={2} aria-hidden="true" />
        </button>
        <button type="button" class="icon-btn sm text-danger" aria-label={t('layer.delete')} title={t('layer.delete')} onclick={() => editor.remove(layer.id)}>
          <Trash2 size={15} strokeWidth={2} aria-hidden="true" />
        </button>
      </div>
    {/if}
  </div>

  {#if layer?.type === 'text'}
    <div>
      <label class="field-label" for="text-content">{t('field.content')}</label>
      <textarea
        bind:this={textarea}
        id="text-content"
        class="input"
        rows="3"
        value={layer.text}
        oninput={(event) => text({ text: event.currentTarget.value }, `text:${layer.id}`)}
      ></textarea>
    </div>

    <div>
      <label class="field-label" for="text-font">{t('field.font')}</label>
      <select
        id="text-font"
        class="input"
        value={layer.font}
        onchange={(event) => {
          const font = event.currentTarget.value as FontId;
          text({ font, uppercase: font === 'anton' ? true : layer.uppercase });
        }}
      >
        {#each FONT_IDS as id (id)}
          <option value={id}>{FONTS[id].label[i18n.locale]}</option>
        {/each}
      </select>
    </div>

    <NumberField
      id="text-size"
      label={t('field.size')}
      value={layer.fontSize}
      min={6}
      max={2000}
      sliderMax={doc ? Math.max(200, Math.round(doc.background.width * 0.3)) : 300}
      slider
      suffix="px"
      onchange={(v) => text({ fontSize: v })}
    />

    <div class="flex items-end justify-between gap-3">
      <div>
        <span class="field-label" id="align-label">{t('field.align')}</span>
        <div class="flex gap-0.5" role="group" aria-labelledby="align-label">
          {#each aligns as option (option.value)}
            <button
              type="button"
              class="icon-btn sm"
              aria-label={t(option.label)}
              aria-pressed={layer.align === option.value}
              onclick={() => text({ align: option.value })}
            >
              {#if option.value === 'left'}
                <AlignLeft size={15} strokeWidth={2} aria-hidden="true" />
              {:else if option.value === 'center'}
                <AlignCenter size={15} strokeWidth={2} aria-hidden="true" />
              {:else}
                <AlignRight size={15} strokeWidth={2} aria-hidden="true" />
              {/if}
            </button>
          {/each}
        </div>
      </div>
      <label class="flex min-h-7 items-center gap-2 text-label">
        <input type="checkbox" class="size-4 accent-current" checked={layer.uppercase} onchange={(event) => text({ uppercase: event.currentTarget.checked })} />
        {t('field.uppercase')}
      </label>
    </div>

    <div class="grid grid-cols-2 gap-3">
      <ColorField id="text-fill" label={t('field.fill')} value={layer.fill} onchange={(v) => text({ fill: v })} />
      <ColorField id="text-stroke" label={t('field.stroke')} value={layer.stroke} onchange={(v) => text({ stroke: v })} />
    </div>

    <NumberField id="text-stroke-width" label={t('field.strokeWidth')} value={layer.strokeWidth} min={0} max={Math.max(40, Math.round(layer.fontSize * 0.25))} step={0.5} slider suffix="px" onchange={(v) => text({ strokeWidth: v })} />
    <NumberField id="text-line-height" label={t('field.lineHeight')} value={layer.lineHeight} min={0.8} max={2.5} step={0.05} slider onchange={(v) => text({ lineHeight: v })} />

    <div class="grid grid-cols-2 gap-3">
      <NumberField id="text-width" label={t('field.boxWidth')} value={layer.width} min={20} max={20000} suffix="px" onchange={(v) => text({ width: v })} />
      <NumberField id="text-rotation" label={t('field.rotation')} value={layer.rotation} min={-180} max={180} step={1} suffix="°" onchange={(v) => text({ rotation: v })} />
      <NumberField id="text-x" label={t('field.x')} value={layer.x} step={1} onchange={(v) => text({ x: v })} />
      <NumberField id="text-y" label={t('field.y')} value={layer.y} step={1} onchange={(v) => text({ y: v })} />
    </div>
  {:else if layer?.type === 'image'}
    <div class="grid grid-cols-2 gap-3">
      <NumberField
        id="image-width"
        label={t('field.width')}
        value={layer.width}
        min={8}
        max={20000}
        suffix="px"
        onchange={(v) => image({ width: v, height: Math.max(8, Math.round((layer.height * v) / layer.width)) })}
      />
      <NumberField
        id="image-height"
        label={t('field.height')}
        value={layer.height}
        min={8}
        max={20000}
        suffix="px"
        onchange={(v) => image({ height: v, width: Math.max(8, Math.round((layer.width * v) / layer.height)) })}
      />
      <NumberField id="image-x" label={t('field.x')} value={layer.x} step={1} onchange={(v) => image({ x: v })} />
      <NumberField id="image-y" label={t('field.y')} value={layer.y} step={1} onchange={(v) => image({ y: v })} />
      <NumberField id="image-rotation" label={t('field.rotation')} value={layer.rotation} min={-180} max={180} suffix="°" onchange={(v) => image({ rotation: v })} />
    </div>
  {:else if doc}
    <p class="m-0 text-label text-ink-2">
      <span class="tabular-nums">{t('canvas.size', { width: doc.background.width, height: doc.background.height + doc.padding.top + doc.padding.bottom })}</span>
    </p>
    {#if doc.background.kind === 'blank'}
      <div class="grid grid-cols-2 gap-3">
        <NumberField
          id="canvas-width"
          label={t('field.width')}
          value={doc.background.width}
          min={64}
          max={4096}
          suffix="px"
          onchange={(v) => editor.change((d) => { d.background.width = v; }, 'canvas:width')}
        />
        <NumberField
          id="canvas-height"
          label={t('field.height')}
          value={doc.background.height}
          min={64}
          max={4096}
          suffix="px"
          onchange={(v) => editor.change((d) => { d.background.height = v; }, 'canvas:height')}
        />
      </div>
      <ColorField
        id="canvas-color"
        label={t('field.bgColor')}
        value={doc.background.color}
        onchange={(v) => editor.change((d) => { if (d.background.kind === 'blank') d.background.color = v; }, 'canvas:color')}
      />
    {/if}
    <NumberField id="pad-top" label={t('field.padTop')} value={doc.padding.top} min={0} max={Math.round(doc.background.height * 1.5)} slider suffix="px" onchange={(v) => editor.setPadding({ top: Math.round(v) }, 'padding:top')} />
    <NumberField id="pad-bottom" label={t('field.padBottom')} value={doc.padding.bottom} min={0} max={Math.round(doc.background.height * 1.5)} slider suffix="px" onchange={(v) => editor.setPadding({ bottom: Math.round(v) }, 'padding:bottom')} />
    <ColorField id="pad-color" label={t('field.padColor')} value={doc.padding.color} onchange={(v) => editor.setPadding({ color: v }, 'padding:color')} />
    <button type="button" class="btn btn-secondary self-start" disabled={editor.busy} onclick={replaceBackground}>
      <ImageUp size={16} strokeWidth={2} aria-hidden="true" />
      {t('canvas.replace')}
    </button>
  {/if}
</section>
