export type ButtonVariant = 'primary' | 'outline' | 'quiet';

/**
 * The button scale (DESIGN.md › Components): lg for the landing's calls to action, md for a
 * screen's main actions, sm inside panels and notices, xs inside lists and dense rows.
 * Sizes are a prop, never height/padding classes on top: two utilities for the same property
 * don't override each other in the order they're written.
 */
export type ButtonSize = 'lg' | 'md' | 'sm' | 'xs';

const base =
  'inline-flex shrink-0 items-center justify-center gap-2 rounded-sm font-sans font-medium ' +
  'transition-colors duration-100 disabled:cursor-not-allowed disabled:opacity-50';

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-ink text-on-ink hover:bg-ink-muted',
  outline: 'border border-rule-strong text-ink hover:bg-paper-sunken',
  quiet: 'text-ink-muted hover:text-ink hover:bg-paper-sunken',
};

const sizes: Record<ButtonSize, { framed: string; quiet: string }> = {
  lg: { framed: 'h-10 px-5 text-ui', quiet: 'h-10 px-3 text-ui' },
  md: { framed: 'h-9 px-4 text-ui', quiet: 'h-8 px-2 text-ui' },
  sm: { framed: 'h-8 px-3 text-ui', quiet: 'h-8 px-2 text-ui' },
  xs: { framed: 'h-7 px-2 text-meta', quiet: 'h-7 px-2 text-meta' },
};

/** Button styling, also used for links that look like buttons. */
export function buttonClass(
  variant: ButtonVariant = 'outline',
  extra = '',
  size: ButtonSize = 'md',
): string {
  const s = sizes[size];
  return `${base} ${variants[variant]} ${variant === 'quiet' ? s.quiet : s.framed} ${extra}`;
}
