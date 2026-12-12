import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/** Open documents per repository and draft ("owner/repo@branch"). Paths only, never content. */
interface TabsState {
  tabs: Record<string, string[]>;
  open: (workspace: string, path: string) => void;
  close: (workspace: string, path: string) => void;
  /** Keeps only tabs whose files still exist. */
  prune: (workspace: string, exists: (path: string) => boolean) => void;
}

const MAX_TABS = 12;

export const useTabsStore = create<TabsState>()(
  persist(
    (set) => ({
      tabs: {},
      open: (workspace, path) => {
        set((s) => {
          const current = s.tabs[workspace] ?? [];
          if (current.includes(path)) return s;
          // Over the limit, the oldest tab makes room.
          const next = [...current, path].slice(-MAX_TABS);
          return { tabs: { ...s.tabs, [workspace]: next } };
        });
      },
      close: (workspace, path) => {
        set((s) => ({
          tabs: { ...s.tabs, [workspace]: (s.tabs[workspace] ?? []).filter((p) => p !== path) },
        }));
      },
      prune: (workspace, exists) => {
        set((s) => {
          const current = s.tabs[workspace] ?? [];
          const next = current.filter(exists);
          return next.length === current.length ? s : { tabs: { ...s.tabs, [workspace]: next } };
        });
      },
    }),
    { name: 'glosa.tabs', storage: createJSONStorage(() => localStorage) },
  ),
);

const EMPTY: string[] = [];

export function useOpenTabs(workspace: string): string[] {
  return useTabsStore((s) => s.tabs[workspace] ?? EMPTY);
}
