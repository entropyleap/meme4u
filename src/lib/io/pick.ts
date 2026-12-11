import { ACCEPT_ATTR } from './import';

/** Open the system file picker and resolve with the chosen file, or null if cancelled. */
export function pickImageFile(): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = ACCEPT_ATTR;
    input.addEventListener('change', () => resolve(input.files?.[0] ?? null), { once: true });
    input.addEventListener('cancel', () => resolve(null), { once: true });
    input.click();
  });
}

/** Read an image from the async clipboard API. */
export async function readClipboardImage(): Promise<Blob | 'empty' | 'denied'> {
  if (!navigator.clipboard?.read) return 'denied';
  try {
    for (const item of await navigator.clipboard.read()) {
      const type = item.types.find((candidate) => candidate.startsWith('image/'));
      if (type) return await item.getType(type);
    }
    return 'empty';
  } catch {
    return 'denied';
  }
}
