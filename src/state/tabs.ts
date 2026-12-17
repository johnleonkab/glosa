import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { RepoRef } from '../core/github/types.ts';
import { moveKey } from '../core/order.ts';

export const SIDE_MIN = 240;
export const SIDE_MAX = 560;
export const SIDE_DEFAULT = 340;

export type SidePanel = 'history' | 'comments';

/** The side column of one open tab: which panel shows (if any) and how wide it is. */
export interface TabPanel {
  side: SidePanel | null;
  sideWidth: number;
}

const DEFAULT_PANEL: TabPanel = { side: null, sideWidth: SIDE_DEFAULT };

/** Key for one repository and draft: "owner/repo@branch". */
export function workspaceKeyOf(repo: RepoRef, branch: string): string {
  return `${repo.owner}/${repo.repo}@${branch}`;
}

const moved = (path: string, from: string, to: string) =>
  path === from || path.startsWith(`${from}/`) ? to + path.slice(from.length) : path;

/** Open documents (and their side panels) per workspace. Paths and layout only, never content. */
interface TabsState {
  tabs: Record<string, string[]>;
  panels: Record<string, Record<string, TabPanel>>;
  open: (workspace: string, path: string) => void;
  close: (workspace: string, path: string) => void;
  /** Follows a renamed file or folder: tabs (and their panels) inside it get the new path. */
  rename: (workspace: string, from: string, to: string) => void;
  /** Puts a tab just before another (or last, with null): tabs are in the person's order. */
  reorder: (workspace: string, path: string, before: string | null) => void;
  /** Keeps only tabs whose files still exist. */
  prune: (workspace: string, exists: (path: string) => boolean) => void;
  setPanel: (workspace: string, path: string, change: Partial<TabPanel>) => void;
}

const MAX_TABS = 12;

const clampSide = (w: number) => Math.min(SIDE_MAX, Math.max(SIDE_MIN, Math.round(w)));

function keepPanels(
  panels: Record<string, TabPanel> | undefined,
  paths: string[],
): Record<string, TabPanel> {
  const out: Record<string, TabPanel> = {};
  for (const path of paths) {
    const panel = panels?.[path];
    if (panel) out[path] = panel;
  }
  return out;
}

export const useTabsStore = create<TabsState>()(
  persist(
    (set) => ({
      tabs: {},
      panels: {},
      open: (workspace, path) => {
        set((s) => {
          const current = s.tabs[workspace] ?? [];
          if (current.includes(path)) return s;
          // Over the limit, the oldest tab makes room.
          const next = [...current, path].slice(-MAX_TABS);
          return {
            tabs: { ...s.tabs, [workspace]: next },
            panels: { ...s.panels, [workspace]: keepPanels(s.panels[workspace], next) },
          };
        });
      },
      close: (workspace, path) => {
        set((s) => {
          const next = (s.tabs[workspace] ?? []).filter((p) => p !== path);
          return {
            tabs: { ...s.tabs, [workspace]: next },
            // A closed tab forgets its panels; reopening starts fresh.
            panels: { ...s.panels, [workspace]: keepPanels(s.panels[workspace], next) },
          };
        });
      },
      rename: (workspace, from, to) => {
        set((s) => {
          const panels: Record<string, TabPanel> = {};
          for (const [path, panel] of Object.entries(s.panels[workspace] ?? {})) {
            panels[moved(path, from, to)] = panel;
          }
          return {
            tabs: {
              ...s.tabs,
              [workspace]: (s.tabs[workspace] ?? []).map((p) => moved(p, from, to)),
            },
            panels: { ...s.panels, [workspace]: panels },
          };
        });
      },
      reorder: (workspace, path, before) => {
        set((s) => {
          const current = s.tabs[workspace] ?? [];
          if (!current.includes(path)) return s;
          return { tabs: { ...s.tabs, [workspace]: moveKey(current, path, before) } };
        });
      },
      prune: (workspace, exists) => {
        set((s) => {
          const current = s.tabs[workspace] ?? [];
          const next = current.filter(exists);
          if (next.length === current.length) return s;
          return {
            tabs: { ...s.tabs, [workspace]: next },
            panels: { ...s.panels, [workspace]: keepPanels(s.panels[workspace], next) },
          };
        });
      },
      setPanel: (workspace, path, change) => {
        set((s) => {
          const current = s.panels[workspace]?.[path] ?? DEFAULT_PANEL;
          const next = { ...current, ...change };
          if (change.sideWidth !== undefined) next.sideWidth = clampSide(next.sideWidth);
          return {
            panels: { ...s.panels, [workspace]: { ...s.panels[workspace], [path]: next } },
          };
        });
      },
    }),
    {
      name: 'glosa.tabs',
      storage: createJSONStorage(() => localStorage),
      version: 1,
      // v0 stored { historyOpen, historyWidth } per tab.
      migrate: (persisted, version) => {
        const state = persisted as Partial<TabsState> & {
          panels?: Record<string, Record<string, { historyOpen?: boolean; historyWidth?: number }>>;
        };
        if (version === 0 && state.panels) {
          for (const tabs of Object.values(state.panels)) {
            for (const [path, old] of Object.entries(tabs)) {
              (tabs as Record<string, TabPanel>)[path] = {
                side: old.historyOpen ? 'history' : null,
                sideWidth: old.historyWidth ?? SIDE_DEFAULT,
              };
            }
          }
        }
        return state;
      },
    },
  ),
);

const EMPTY: string[] = [];

export function useOpenTabs(workspace: string): string[] {
  return useTabsStore((s) => s.tabs[workspace] ?? EMPTY);
}

export function useTabPanel(workspace: string, path: string): TabPanel {
  return useTabsStore((s) => s.panels[workspace]?.[path] ?? DEFAULT_PANEL);
}
