import type { ReactNode } from 'react';

/** One setting: name and explanation on the left, its control on the right (stacked on phones). */
export function SettingRow({
  title,
  description,
  children,
  id,
}: {
  title: string;
  description?: ReactNode;
  children?: ReactNode;
  id?: string;
}) {
  return (
    <div className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-8">
      <div className="min-w-0">
        <p id={id} className="font-medium text-ink">
          {title}
        </p>
        {description && <div className="mt-0.5 text-ink-muted">{description}</div>}
      </div>
      {children && <div className="flex shrink-0 flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

/** A titled group of settings rows, framed like the rest of the interface. */
export function SettingGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-8">
      <h3 className="mb-2 font-mono text-meta uppercase tracking-wide text-ink-faint">{title}</h3>
      <div className="divide-y divide-rule rounded-md border border-rule bg-paper-raised px-4">
        {children}
      </div>
    </section>
  );
}
