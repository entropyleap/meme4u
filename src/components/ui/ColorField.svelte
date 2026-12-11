<script lang="ts">
  let { id, label, value, onchange }: { id: string; label: string; value: string; onchange: (value: string) => void } = $props();
</script>

<div class="flex items-center gap-2">
  <input {id} type="color" {value} oninput={(event) => onchange(event.currentTarget.value)} />
  <label for={id} class="text-label text-ink">{label}</label>
</div>
