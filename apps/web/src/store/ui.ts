import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Locale } from '../lib/i18n';

export type Theme = 'blond' | 'noir';

interface UiState {
  theme: Theme;
  locale: Locale;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
  setLocale: (locale: Locale) => void;
}

function initialTheme(): Theme {
  if (typeof window === 'undefined') return 'blond';
  const saved = window.localStorage.getItem('znuta-ui');
  if (saved) {
    try {
      const parsed = JSON.parse(saved) as { state?: { theme?: Theme } };
      if (parsed.state?.theme === 'noir' || parsed.state?.theme === 'blond') return parsed.state.theme;
    } catch {
      // ignore malformed persisted state
    }
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'noir' : 'blond';
}

export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      theme: initialTheme(),
      locale: 'pl',
      setTheme: (theme) => set({ theme }),
      toggleTheme: () => set((state) => ({ theme: state.theme === 'blond' ? 'noir' : 'blond' })),
      setLocale: (locale) => set({ locale }),
    }),
    { name: 'znuta-ui' },
  ),
);

export function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
}
