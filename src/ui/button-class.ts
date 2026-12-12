export type ButtonVariant = 'primary' | 'outline' | 'quiet';

const base =
  'inline-flex items-center justify-center gap-2 rounded-sm font-sans text-ui font-medium ' +
  'transition-colors duration-100 disabled:cursor-not-allowed disabled:opacity-50';

const variants: Record<ButtonVariant, string> = {
  primary: 'h-9 px-4 bg-ink text-on-ink hover:bg-ink-muted',
  outline: 'h-9 px-4 border border-rule-strong text-ink hover:bg-paper-sunken',
  quiet: 'h-8 px-2 text-ink-muted hover:text-ink hover:bg-paper-sunken',
};

/** Button styling, also used for links that look like buttons. */
export function buttonClass(variant: ButtonVariant = 'outline', extra = ''): string {
  return `${base} ${variants[variant]} ${extra}`;
}
