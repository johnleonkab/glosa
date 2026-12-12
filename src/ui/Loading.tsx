import { useTranslation } from 'react-i18next';

export function Loading({ label }: { label?: string }) {
  const { t } = useTranslation();
  return (
    <p role="status" className="font-mono text-meta text-ink-faint">
      {label ?? t('common.loading')}
    </p>
  );
}
