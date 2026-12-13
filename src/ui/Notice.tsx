import type { ReactNode } from 'react';

interface NoticeProps {
  tone?: 'neutral' | 'change';
  children: ReactNode;
  action?: ReactNode;
}

/** An inline note set like a margin gloss: a rule on the left, never a floating card. */
export function Notice({ tone = 'neutral', children, action }: NoticeProps) {
  const rule = tone === 'change' ? 'border-rubric' : 'border-rule-strong';
  return (
    <div
      role={tone === 'change' ? 'alert' : 'status'}
      data-motion=""
      className={`motion-fade-in flex items-start gap-4 border-l-2 ${rule} py-1 pl-3 text-ui text-ink-muted`}
    >
      <div className="flex-1">{children}</div>
      {action}
    </div>
  );
}
