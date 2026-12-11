<script lang="ts">
  let {
    id,
    label,
    value,
    min,
    max,
    sliderMax,
    step = 1,
    slider = false,
    suffix,
    onchange,
  }: {
    id: string;
    label: string;
    value: number;
    min?: number;
    max?: number;
    sliderMax?: number;
    step?: number;
    slider?: boolean;
    suffix?: string;
    onchange: (value: number) => void;
  } = $props();

  function commit(raw: string) {
    const parsed = Number(raw);
    if (raw === '' || !Number.isFinite(parsed)) return;
    const clamped = Math.min(max ?? Infinity, Math.max(min ?? -Infinity, parsed));
    onchange(clamped);
  }
</script>

<div>
  <label class="field-label" for={id}>{label}</label>
  <div class="flex items-center gap-2">
    {#if slider}
      <input
        type="range"
        class="min-w-0 flex-1"
        aria-label={label}
        {min}
        max={sliderMax ?? max}
        {step}
        value={Math.min(sliderMax ?? max ?? Infinity, value)}
        oninput={(event) => commit(event.currentTarget.value)}
      />
    {/if}
    <div class="relative" class:w-20={slider} class:w-full={!slider}>
      <input
        {id}
        type="number"
        class="input"
        class:pe-7={suffix}
        {min}
        {max}
        {step}
        value={Math.round(value * 100) / 100}
        oninput={(event) => commit(event.currentTarget.value)}
      />
      {#if suffix}
        <span class="pointer-events-none absolute inset-y-0 end-2 flex items-center text-caption text-ink-2" aria-hidden="true">{suffix}</span>
      {/if}
    </div>
  </div>
</div>
