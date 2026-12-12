import type { CSSProperties } from 'react';
import { extensionColor, extensionLabel } from './file-type';
import { DocumentIcon } from './icons';

/** File type as a small colored tag ("MD", "PNG"), or a plain page icon when there is none. */
export function FileTypeBadge({ name }: { name: string }) {
  const ext = extensionLabel(name);
  if (!ext) {
    return (
      <span className="flex w-7 shrink-0 items-center text-ink-faint">
        <DocumentIcon width={14} height={14} />
      </span>
    );
  }
  const style = { '--ext': `var(--ext-${extensionColor(ext)})` } as CSSProperties;
  return (
    <span className="flex w-7 shrink-0 items-center" aria-hidden="true">
      <span
        style={style}
        className="max-w-7 truncate rounded-sm bg-[color-mix(in_oklab,var(--ext)_12%,transparent)] px-[3px] font-mono text-[0.5625rem] font-medium uppercase leading-[0.875rem] tracking-tight text-[var(--ext)]"
      >
        {ext}
      </span>
    </span>
  );
}
