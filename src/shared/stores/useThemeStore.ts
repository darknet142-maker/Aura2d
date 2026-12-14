import { create } from 'zustand';

export type DropThemeMode = 'light' | 'dark';

const THEME_STORAGE_KEY = 'drop_theme_mode_v1';

function readInitialTheme(): DropThemeMode {
  if (typeof window === 'undefined') return 'light';
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // Ignore storage access errors
  }
  return 'light';
}

export function applyDropThemeToDocument(mode: DropThemeMode): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-theme', mode);
  root.style.colorScheme = mode;

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', mode === 'dark' ? '#0C071E' : '#681BFF');
  }

  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, mode);
  } catch {
    // Ignore storage errors
  }
}

interface ThemeStoreState {
  theme: DropThemeMode;
  setTheme: (mode: DropThemeMode) => void;
  toggleTheme: () => void;
  hydrateTheme: () => void;
}

const initialTheme = readInitialTheme();
if (typeof document !== 'undefined') {
  applyDropThemeToDocument(initialTheme);
}

export const useThemeStore = create<ThemeStoreState>((set, get) => ({
  theme: initialTheme,
  setTheme: (mode) => {
    applyDropThemeToDocument(mode);
    set({ theme: mode });
  },
  toggleTheme: () => {
    const next: DropThemeMode = get().theme === 'dark' ? 'light' : 'dark';
    applyDropThemeToDocument(next);
    set({ theme: next });
  },
  hydrateTheme: () => {
    const mode = readInitialTheme();
    applyDropThemeToDocument(mode);
    set({ theme: mode });
  },
}));
