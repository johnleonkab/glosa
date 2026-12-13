import type { ReactNode } from 'react';
import { create } from 'zustand';
import type { Shortcut } from '../ui/shortcuts';

/** Something quick open can find: a document, a draft, or an action. */
export interface PaletteItem {
  id: string;
  group: 'recent' | 'files' | 'drafts' | 'actions';
  label: string;
  /** Smaller text after the label (a document's folder). */
  detail?: string;
  /** Extra words it can be found by (not shown). */
  keywords?: string;
  icon?: ReactNode;
  shortcut?: Shortcut;
  /** Files: match the whole path, the name counting double. */
  path?: string;
  onSelect: () => void;
}

interface PaletteState {
  open: boolean;
  /** What the search box starts with (">" for actions only). */
  initialQuery: string;
  show: (initialQuery?: string) => void;
  hide: () => void;
  /** What each screen offers, by source (the app's actions, the open space…). */
  sources: Record<string, PaletteItem[]>;
  setSource: (key: string, items: PaletteItem[] | null) => void;
}

/** Quick open (⌘P). UI state only: the items point at data that lives elsewhere. */
export const usePaletteStore = create<PaletteState>()((set) => ({
  open: false,
  initialQuery: '',
  show: (initialQuery = '') => {
    set({ open: true, initialQuery });
  },
  hide: () => {
    set({ open: false });
  },
  sources: {},
  setSource: (key, items) => {
    set((s) => {
      const sources = { ...s.sources };
      if (items) sources[key] = items;
      else Reflect.deleteProperty(sources, key);
      return { sources };
    });
  },
}));
