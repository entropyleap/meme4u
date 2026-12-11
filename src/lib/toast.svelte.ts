import type { MessageKey } from './i18n.svelte';

export interface Toast {
  id: number;
  key: MessageKey;
  params?: Record<string, string | number>;
  tone: 'info' | 'error';
}

let nextId = 1;

export const toasts = $state<{ items: Toast[] }>({ items: [] });

export function dismissToast(id: number): void {
  toasts.items = toasts.items.filter((toast) => toast.id !== id);
}

/** Info notices fade after a few seconds; errors stay until dismissed. */
export function notify(key: MessageKey, params?: Record<string, string | number>, tone: Toast['tone'] = 'info'): void {
  const id = nextId++;
  toasts.items = [...toasts.items.filter((toast) => toast.key !== key), { id, key, params, tone }];
  if (tone === 'info') setTimeout(() => dismissToast(id), 5000);
}
