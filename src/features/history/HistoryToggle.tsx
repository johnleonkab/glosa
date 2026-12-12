import { useTranslation } from 'react-i18next';
import { HistoryIcon } from '../../ui/icons';

/** Opens and closes the file's history column. */
export function HistoryToggle({
  open,
  controls,
  onToggle,
}: {
  open: boolean;
  controls: string;
  onToggle: () => void;
}) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      aria-label={t('history.title')}
      title={t('history.title')}
      aria-pressed={open}
      aria-controls={controls}
      onClick={onToggle}
      className={[
        'grid size-8 shrink-0 place-items-center rounded-sm transition-colors duration-100',
        open ? 'bg-paper-sunken text-ink' : 'text-ink-muted hover:bg-paper-sunken hover:text-ink',
      ].join(' ')}
    >
      <HistoryIcon />
    </button>
  );
}
