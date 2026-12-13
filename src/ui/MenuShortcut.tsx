import { shortcutLabel, type Shortcut } from './shortcuts';

/** The shortcut column of a menu item, on the right as in native menus. */
export function MenuShortcut({ shortcut }: { shortcut: Shortcut | undefined }) {
  if (!shortcut) return null;
  return (
    <kbd className="ml-auto pl-6 font-sans text-meta text-ink-faint">{shortcutLabel(shortcut)}</kbd>
  );
}
