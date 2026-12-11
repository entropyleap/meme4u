export type Theme = 'light' | 'dark';

const SHARED_STORAGE_KEY = 'tools37-theme';
const STORAGE_KEY = 'meme4u-theme';

function currentTheme(): Theme {
  if (typeof document === 'undefined') return 'light';
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

export const theme = $state({ value: currentTheme() });

/** Swap themes without every color transition firing at once. */
export function setTheme(next: Theme): void {
  const root = document.documentElement;
  root.classList.add('theme-switching');
  root.dataset.theme = next;
  theme.value = next;
  try {
    localStorage.setItem(SHARED_STORAGE_KEY, next);
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // Private mode: the choice still applies for this visit.
  }
  void root.offsetHeight;
  requestAnimationFrame(() => root.classList.remove('theme-switching'));
}

/** Follow the system theme until the person picks one. */
export function watchSystemTheme(): () => void {
  const query = matchMedia('(prefers-color-scheme: dark)');
  const onChange = (event: MediaQueryListEvent) => {
    let stored: string | null = null;
    try {
      stored = localStorage.getItem(SHARED_STORAGE_KEY) ?? localStorage.getItem(STORAGE_KEY);
    } catch {
      stored = null;
    }
    if (!stored) {
      document.documentElement.dataset.theme = event.matches ? 'dark' : 'light';
      theme.value = event.matches ? 'dark' : 'light';
    }
  };
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}
