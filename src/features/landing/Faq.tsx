import { Trans, useTranslation } from 'react-i18next';
import { Link } from 'react-router';

const QUESTIONS = [
  'git',
  'storage',
  'existing',
  'private',
  'leaving',
  'comments',
  'price',
  'selfHost',
] as const;

/** Real questions people ask before trusting a tool with their documents. */
export function Faq() {
  const { t } = useTranslation();
  return (
    <section aria-labelledby="faq-title" className="border-t border-rule">
      <div className="mx-auto grid max-w-6xl gap-10 px-6 py-20 md:px-10 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:gap-16">
        <h2 id="faq-title" className="font-serif text-title font-medium">
          {t('landing.faq.title')}
        </h2>
        <div className="divide-y divide-rule border-y border-rule">
          {QUESTIONS.map((q) => (
            <details key={q} className="group py-1">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-sm py-3 font-serif text-lede text-ink marker:hidden [&::-webkit-details-marker]:hidden">
                {t(`landing.faq.${q}.q`)}
                <span
                  aria-hidden="true"
                  className="text-ink-faint transition-transform duration-100 group-open:rotate-45"
                >
                  +
                </span>
              </summary>
              <p className="max-w-[40rem] pb-4 text-ink-muted">
                <Trans
                  i18nKey={`landing.faq.${q}.a`}
                  components={[
                    <Link
                      key="guide"
                      to="/self-hosting"
                      className="text-lapis underline underline-offset-2"
                    />,
                  ]}
                />
              </p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
