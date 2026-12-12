import { useTranslation } from 'react-i18next';
import { usePublicConfig } from '../app/queries';
import { ExternalIcon } from './icons';

/**
 * Link to this instance's source code. Glosa is AGPL-3.0, which asks every instance to offer
 * its source to the people who use it over the network (section 13).
 */
export function SourceLink({ className = '' }: { className?: string }) {
  const { t } = useTranslation();
  const url = usePublicConfig().data?.sourceUrl;
  if (!url) return null;
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className={`inline-flex items-center gap-1 rounded-sm text-lapis underline-offset-2 hover:underline ${className}`}
    >
      {t('common.sourceCode')}
      <ExternalIcon width={12} height={12} />
    </a>
  );
}
