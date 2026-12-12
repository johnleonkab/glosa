import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { FileTypeBadge } from '../../ui/FileTypeBadge';
import { ChevronIcon, FolderOpenIcon } from '../../ui/icons';

/** A small piece of the real interface, framed like the document page. */
function Fragment({ children }: { children: ReactNode }) {
  return (
    <div aria-hidden="true" className="rounded-md border border-rule bg-paper-raised p-5 text-ui">
      {children}
    </div>
  );
}

function SavingFragment() {
  const { t } = useTranslation();
  return (
    <Fragment>
      <ol className="space-y-3">
        <li className="flex items-center gap-2">
          <span className="size-1.5 rounded-full bg-rubric" />
          <span className="text-ink">{t('editor.unsaved')}</span>
        </li>
        <li className="flex items-center gap-2">
          <span className="size-1.5 rounded-full bg-rule-strong" />
          <span className="text-ink-muted">{t('editor.savedLocally')}</span>
        </li>
      </ol>
      <div className="mt-4 rounded-md border border-rule p-3">
        <p className="font-medium text-ink">{t('save.messageLabel')}</p>
        <p className="mt-2 rounded-sm border border-rule-strong bg-paper px-2.5 py-1.5 font-serif text-ink">
          {t('landing.tour.saving.example')}
        </p>
        <p className="mt-3 flex justify-end">
          <span className="rounded-sm bg-ink px-2.5 py-1 text-meta font-medium text-on-ink">
            {t('save.confirm')}
          </span>
        </p>
      </div>
    </Fragment>
  );
}

function PropertiesFragment() {
  const { t } = useTranslation();
  return (
    <Fragment>
      <div className="grid gap-4 sm:grid-cols-[auto_1fr] sm:items-start">
        <pre className="rounded-sm bg-paper-sunken px-3 py-2 font-mono text-meta leading-relaxed text-ink-muted">
          {`---\ntitle: ${t('landing.specimen.title')}\ndraft: false\ntags: [beta, web]\n---`}
        </pre>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
          <dt className="text-meta text-ink-muted">title</dt>
          <dd className="text-ink">{t('landing.specimen.title')}</dd>
          <dt className="text-meta text-ink-muted">draft</dt>
          <dd className="text-ink">{t('properties.no')}</dd>
          <dt className="text-meta text-ink-muted">tags</dt>
          <dd className="flex gap-1.5">
            <span className="rounded-sm border border-rule-strong px-1.5 text-meta text-ink-muted">
              beta
            </span>
            <span className="rounded-sm border border-rule-strong px-1.5 text-meta text-ink-muted">
              web
            </span>
          </dd>
        </dl>
      </div>
    </Fragment>
  );
}

function ImagesFragment() {
  return (
    <Fragment>
      <ul className="space-y-1 rounded-sm bg-paper-sunken p-2">
        <li className="flex items-center gap-1 px-1 text-ink-muted">
          <ChevronIcon width={12} height={12} className="rotate-90 text-ink-faint" />
          <FolderOpenIcon />
          <span className="ml-1">docs</span>
        </li>
        <li className="flex items-center gap-1 pl-6 text-ink-muted">
          <ChevronIcon width={12} height={12} className="rotate-90 text-ink-faint" />
          <FolderOpenIcon />
          <span className="ml-1">assets</span>
        </li>
        <li className="flex items-center gap-1 pl-12 text-ink">
          <FileTypeBadge name="portada-lq3k2a.png" />
          <span>portada-lq3k2a.png</span>
        </li>
        <li className="flex items-center gap-1 pl-7 font-medium text-ink">
          <FileTypeBadge name="plan.md" />
          <span>plan.md</span>
        </li>
      </ul>
      <p className="mt-3 font-mono text-meta text-ink-muted">
        ![Portada](assets/portada-lq3k2a.png)
      </p>
    </Fragment>
  );
}

function IntactFragment() {
  const { t } = useTranslation();
  return (
    <Fragment>
      <div className="prose-glosa text-[0.9375rem]">
        <p>
          {t('landing.tour.intact.sample')}
          <sup className="glosa-footnote-ref">1</sup>{' '}
          <code className="glosa-raw-inline">&lt;kbd&gt;</code>⌘
          <code className="glosa-raw-inline">&lt;/kbd&gt;</code>
        </p>
        <pre className="glosa-raw-block">{`<details>\n<summary>${t('landing.tour.intact.more')}</summary>\n…\n</details>`}</pre>
      </div>
    </Fragment>
  );
}

const ITEMS = [
  { key: 'saving', fragment: <SavingFragment /> },
  { key: 'properties', fragment: <PropertiesFragment /> },
  { key: 'images', fragment: <ImagesFragment /> },
  { key: 'intact', fragment: <IntactFragment /> },
] as const;

/** What working in Glosa is like, each idea shown with the piece of interface that does it. */
export function Tour() {
  const { t } = useTranslation();
  return (
    <section aria-labelledby="tour-title" className="border-t border-rule">
      <div className="mx-auto max-w-6xl px-6 py-20 md:px-10">
        <h2 id="tour-title" className="max-w-xl font-serif text-title font-medium">
          {t('landing.tour.title')}
        </h2>
        <div className="mt-12 divide-y divide-rule border-y border-rule">
          {ITEMS.map((item, index) => (
            <div key={item.key} className="grid items-center gap-8 py-10 lg:grid-cols-2 lg:gap-16">
              <div className={index % 2 === 1 ? 'lg:order-2' : ''}>
                <h3 className="font-serif text-lede font-medium text-ink">
                  {t(`landing.tour.${item.key}.title`)}
                </h3>
                <p className="mt-3 max-w-[34rem] text-ink-muted">
                  {t(`landing.tour.${item.key}.body`)}
                </p>
              </div>
              <div className={index % 2 === 1 ? 'lg:order-1' : ''}>{item.fragment}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
