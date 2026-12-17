import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export const SIDEBAR_MIN = 200;
export const SIDEBAR_MAX = 520;
const SIDEBAR_DEFAULT = 288;

const clampWidth = (w: number) => Math.min(SIDEBAR_MAX, Math.max(SIDEBAR_MIN, Math.round(w)));

export type ThemePreference = 'system' | 'light' | 'dark';

interface UiState {
  theme: ThemePreference;
  setTheme: (theme: ThemePreference) => void;
  sidebarOpen: boolean;
  /** Wide screens: the file list is hidden and the document takes the whole width. */
  sidebarCollapsed: boolean;
  sidebarWidth: number;
  setSidebarCollapsed: (collapsed: boolean) => void;
  setSidebarOpen: (open: boolean) => void;
  setSidebarWidth: (width: number) => void;
}

/** Per-device UI preferences. Content never goes here. */
export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      theme: 'system',
      setTheme: (theme) => {
        set({ theme });
      },
      sidebarOpen: false,
      sidebarCollapsed: false,
      sidebarWidth: SIDEBAR_DEFAULT,
      setSidebarCollapsed: (sidebarCollapsed) => {
        set({ sidebarCollapsed });
      },
      setSidebarOpen: (sidebarOpen) => {
        set({ sidebarOpen });
      },
      setSidebarWidth: (width) => {
        set({ sidebarWidth: clampWidth(width) });
      },
    }),
    {
      name: 'glosa.ui',
      storage: createJSONStorage(() => localStorage),
      // public/theme-init.js reads `theme` from this same key before the app loads.
      partialize: (s) => ({
        sidebarWidth: s.sidebarWidth,
        sidebarCollapsed: s.sidebarCollapsed,
        theme: s.theme,
      }),
    },
  ),
);
