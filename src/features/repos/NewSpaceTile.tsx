import { useTranslation } from 'react-i18next';
import { PlusIcon } from '../../ui/icons';

/** The first tile in the spaces grid: an empty folder that creates a new space. */
export function NewSpaceTile({ onClick }: { onClick: () => void }) {
  const { t } = useTranslation();
  return (
    <button type="button" onClick={onClick} className="group block w-full rounded-md text-left">
      <div aria-hidden="true" className="relative pt-3">
        <span className="absolute left-0 top-0 h-3.5 w-20 rounded-t-md border border-b-0 border-dashed border-rule-strong transition-colors duration-100 group-hover:border-ink-faint" />
        <div className="relative grid h-40 place-items-center rounded-md rounded-tl-none border border-dashed border-rule-strong text-ink-faint transition-colors duration-100 group-hover:border-ink-faint group-hover:text-ink">
          <PlusIcon width={28} height={28} strokeWidth={1.25} />
        </div>
      </div>
      <div className="mt-2.5 px-0.5">
        <p className="font-serif text-lede leading-tight text-ink-muted group-hover:text-ink">
          {t('spaces.new')}
        </p>
        <p className="mt-0.5 text-meta text-ink-faint">{t('spaces.newHint')}</p>
      </div>
    </button>
  );
}
