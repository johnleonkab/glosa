import { useTranslation } from 'react-i18next';
import { CommentIcon } from '../../ui/icons';

/** Opens the comments column; shows how many conversations are open on this document. */
export function CommentsToggle(props: {
  open: boolean;
  count: number;
  controls: string;
  onToggle: () => void;
}) {
  const { open, count, controls, onToggle } = props;
  const { t } = useTranslation();
  const label = count > 0 ? t('comments.toggleCount', { count }) : t('comments.title');
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={open}
      aria-controls={controls}
      onClick={onToggle}
      className={[
        'flex h-8 shrink-0 items-center gap-1 rounded-sm px-2 transition-colors duration-100',
        open ? 'bg-paper-sunken text-ink' : 'text-ink-muted hover:bg-paper-sunken hover:text-ink',
      ].join(' ')}
    >
      <CommentIcon />
      {count > 0 && <span className="font-mono text-meta tabular-nums">{count}</span>}
    </button>
  );
}
