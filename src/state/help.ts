import { create } from 'zustand';

/** Whether the keyboard shortcuts help is open (opened by ⌘/ or from the account menu). */
export const useHelpStore = create<{
  shortcutsOpen: boolean;
  setShortcutsOpen: (v: boolean) => void;
}>()((set) => ({
  shortcutsOpen: false,
  setShortcutsOpen: (shortcutsOpen) => {
    set({ shortcutsOpen });
  },
}));
