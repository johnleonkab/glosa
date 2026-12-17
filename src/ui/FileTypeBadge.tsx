import type { CSSProperties } from 'react';
import { extensionColor, extensionLabel } from './file-type';
import { isViewFile } from '../core/views/view.ts';
import { DocumentIcon, TableIcon } from './icons';

/** File type as a small colored tag ("MD", "PNG"), or a plain page icon when there is none. */
export function FileTypeBadge({ name }: { name: string }) {
  if (isViewFile(name)) {
    return (
      <span className="flex w-7 shrink-0 items-center text-lapis" aria-hidden="true">
        <TableIcon width={14} height={14} />
      </span>
    );
  }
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
        className="max-w-7 truncate rounded-sm bg-[color-mix(in_oklab,var(--ext)_12%,transparent)] px-[3px] text-[0.625rem] font-bold leading-[0.875rem] text-[var(--ext)]"
      >
        {ext}
      </span>
    </span>
  );
}
