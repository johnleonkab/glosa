import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type ViewMode = 'edit' | 'split' | 'preview';

interface UiState {
  viewMode: ViewMode;
  sidebarOpen: boolean;
  setViewMode: (mode: ViewMode) => void;
  setSidebarOpen: (open: boolean) => void;
}

/** Per-device UI preferences. Content never goes here. */
export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      viewMode: 'split',
      sidebarOpen: false,
      setViewMode: (viewMode) => {
        set({ viewMode });
      },
      setSidebarOpen: (sidebarOpen) => {
        set({ sidebarOpen });
      },
    }),
    {
      name: 'glosa.ui',
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ viewMode: s.viewMode }),
    },
  ),
);
