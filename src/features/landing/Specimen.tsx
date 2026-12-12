import { useTranslation } from 'react-i18next';
import { CommentIcon, HistoryIcon } from '../../ui/icons';

/**
 * The hero image is Glosa itself: a page with its editor bar, a passage marked in blue pencil,
 * the margin note about it, and the document's history. Drawn with the product's own styles,
 * not a screenshot and not fake window chrome.
 */
export function Specimen() {
  const { t } = useTranslation();
  return (
    <figure
      aria-label={t('landing.specimen.label')}
      className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_13rem] lg:gap-5"
    >
      <div className="overflow-hidden rounded-md border border-rule bg-paper-raised">
        {/* The real editor bar, in its real state. */}
        <div aria-hidden="true" className="flex h-10 items-center gap-3 border-b border-rule px-4">
          <span className="flex min-w-0 flex-1 items-center gap-2 text-meta text-ink">
            <span className="size-1.5 shrink-0 rounded-full bg-rubric" />
            <span className="truncate">{t('editor.unsaved')}</span>
          </span>
          <span className="shrink-0 rounded-sm bg-ink px-2.5 py-1 text-meta font-medium text-on-ink">
            {t('editor.saveVersion')}
          </span>
          <span className="flex items-center gap-1 rounded-sm bg-paper-sunken px-1.5 py-1 text-ink">
            <CommentIcon width={14} height={14} />
            <span className="text-meta">1</span>
          </span>
          <HistoryIcon width={14} height={14} className="text-ink-muted" />
        </div>

        <div className="prose-glosa px-6 py-6 text-[0.9375rem] leading-[1.6rem] sm:px-8">
          <h2 className="!mt-0 !border-0 !pb-0 !text-[1.625rem]">{t('landing.specimen.title')}</h2>
          <p>
            {t('landing.specimen.before')}
            <span className="glosa-landing-mark">{t('landing.specimen.marked')}</span>
            {t('landing.specimen.after')}
          </p>
          <ul>
            <li>{t('landing.specimen.item1')}</li>
            <li>{t('landing.specimen.item2')}</li>
          </ul>
        </div>
      </div>

      {/* The margin: a note in blue pencil, then the history. */}
      <div className="space-y-4 text-meta">
        <div className="glosa-landing-note rounded-md border border-note bg-paper-raised p-3">
          <blockquote className="border-l-2 border-note pl-2 font-serif italic text-ink-muted">
            {t('landing.specimen.marked')}
          </blockquote>
          <p className="mt-2 text-ui leading-snug text-ink">{t('landing.specimen.note')}</p>
          <p className="mt-1.5 text-ink-muted">
            <span className="font-semibold text-ink">Ana</span> {t('landing.specimen.noteWhen')}
          </p>
        </div>

        <div className="rounded-md border border-rule bg-paper-raised p-3">
          <p className="font-semibold text-ink-muted">{t('history.title')}</p>
          <ol className="mt-2 space-y-2 border-l border-rule pl-3">
            <li className="relative">
              <span className="absolute -left-[1.1rem] top-1 size-2 rounded-full bg-ink" />
              <p className="text-ink">{t('landing.specimen.v1')}</p>
              <p className="text-ink-muted">{t('landing.specimen.v1When')}</p>
            </li>
            <li className="relative">
              <span className="absolute -left-[1.1rem] top-1 size-2 rounded-full bg-rule-strong" />
              <p className="text-ink">{t('landing.specimen.v2')}</p>
              <p className="text-ink-muted">{t('landing.specimen.v2When')}</p>
            </li>
          </ol>
        </div>
      </div>
    </figure>
  );
}
