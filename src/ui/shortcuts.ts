const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.userAgent);

/**
 * Shortcut label for the platform: "⌥⇧⌘K" on Apple devices (Apple's modifier order),
 * "Ctrl+Alt+Shift+K" elsewhere.
 */
export function shortcut(key: string, shift = false, alt = false): string {
  return isMac
    ? `${alt ? '⌥' : ''}${shift ? '⇧' : ''}⌘${key}`
    : `Ctrl+${alt ? 'Alt+' : ''}${shift ? 'Shift+' : ''}${key}`;
}

/** An app-wide shortcut: the command key (⌘ / Ctrl) plus `code`, with optional ⇧ and ⌥. */
export interface Shortcut {
  /** What the label shows ("S"). */
  key: string;
  /** KeyboardEvent.code ("KeyS"): stable when ⌥ changes the typed character on macOS. */
  code: string;
  shift?: boolean;
  alt?: boolean;
}

/** The app's own shortcuts (the editor's formatting ones live in its toolbar). */
export const SHORTCUTS = {
  saveVersion: { key: 'S', code: 'KeyS' },
  drafts: { key: 'D', code: 'KeyD', shift: true },
  newDocument: { key: 'N', code: 'KeyN', alt: true },
  comment: { key: 'M', code: 'KeyM', alt: true },
  settings: { key: ',', code: 'Comma' },
  shortcuts: { key: '/', code: 'Slash' },
  quickOpen: { key: 'P', code: 'KeyP' },
  commands: { key: 'P', code: 'KeyP', shift: true },
  toggleFiles: { key: '\\', code: 'Backslash' },
} satisfies Record<string, Shortcut>;

export function shortcutLabel(s: Shortcut): string {
  return shortcut(s.key, s.shift, s.alt);
}

/** For aria-keyshortcuts, so assistive technology announces the shortcut. */
export function ariaShortcut(s: Shortcut): string {
  return [isMac ? 'Meta' : 'Control', s.alt ? 'Alt' : '', s.shift ? 'Shift' : '', s.key]
    .filter(Boolean)
    .join('+');
}

export function matchesShortcut(
  e: Pick<KeyboardEvent, 'metaKey' | 'ctrlKey' | 'shiftKey' | 'altKey' | 'code'>,
  s: Shortcut,
): boolean {
  const command = isMac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey;
  return (
    command && e.code === s.code && e.shiftKey === Boolean(s.shift) && e.altKey === Boolean(s.alt)
  );
}

/** Props that announce an element's shortcut to assistive technology (none without one). */
export function shortcutProps(s: Shortcut | undefined): { 'aria-keyshortcuts'?: string } {
  return s ? { 'aria-keyshortcuts': ariaShortcut(s) } : {};
}

/** Runs a shortcut as if it had been pressed (quick open uses it to reach the same handler). */
export function pressShortcut(s: Shortcut): void {
  window.dispatchEvent(
    new KeyboardEvent('keydown', {
      key: s.key.toLowerCase(),
      code: s.code,
      metaKey: isMac,
      ctrlKey: !isMac,
      shiftKey: Boolean(s.shift),
      altKey: Boolean(s.alt),
      bubbles: true,
      cancelable: true,
    }),
  );
}
