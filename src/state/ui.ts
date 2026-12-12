import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export const SIDEBAR_MIN = 200;
export const SIDEBAR_MAX = 520;
const SIDEBAR_DEFAULT = 288;

const clampWidth = (w: number) => Math.min(SIDEBAR_MAX, Math.max(SIDEBAR_MIN, Math.round(w)));

interface UiState {
  sidebarOpen: boolean;
  sidebarWidth: number;
  setSidebarOpen: (open: boolean) => void;
  setSidebarWidth: (width: number) => void;
}

/** Per-device UI preferences. Content never goes here. */
export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      sidebarOpen: false,
      sidebarWidth: SIDEBAR_DEFAULT,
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
      partialize: (s) => ({ sidebarWidth: s.sidebarWidth }),
    },
  ),
);
