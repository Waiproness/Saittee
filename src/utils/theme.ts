import { useSyncExternalStore } from 'react';

export type ThemeMode = 'light' | 'dark';

const KEY = 'saittee:theme';
const listeners = new Set<() => void>();

function readInitial(): ThemeMode {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {}
  return typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

let currentTheme: ThemeMode = typeof document !== 'undefined' ? readInitial() : 'light';

export function applyTheme(mode: ThemeMode = currentTheme) {
  currentTheme = mode;
  if (typeof document !== 'undefined') document.documentElement.dataset.theme = mode;
  try {
    localStorage.setItem(KEY, mode);
  } catch {}
  listeners.forEach((fn) => fn());
}

export function toggleTheme() {
  applyTheme(currentTheme === 'dark' ? 'light' : 'dark');
}

export function useTheme(): [ThemeMode, () => void] {
  const mode = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => currentTheme,
    () => 'light' as ThemeMode,
  );
  return [mode, toggleTheme];
}
