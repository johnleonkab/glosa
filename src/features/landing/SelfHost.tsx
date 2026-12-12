import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { buttonClass } from '../../ui/button-class';

const OPTIONS = ['cloudflare', 'vps', 'local'] as const;

/** Glosa is free software: three ways to run your own, and the guide. */
export function SelfHost() {
  const { t } = useTranslation();
  return (
    <section aria-labelledby="self-host-title" className="border-t border-rule bg-paper-raised">
      <div className="mx-auto grid max-w-6xl gap-10 px-6 py-20 md:px-10 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:gap-16">
        <div>
          <h2 id="self-host-title" className="font-serif text-title font-medium">
            {t('landing.selfHost.title')}
          </h2>
          <p className="mt-3 font-serif text-lede text-ink-muted">{t('landing.selfHost.body')}</p>
          <Link to="/self-hosting" className={buttonClass('outline', 'mt-6')}>
            {t('landing.selfHost.cta')}
          </Link>
        </div>
        <dl className="divide-y divide-rule border-y border-rule">
          {OPTIONS.map((option) => (
            <div key={option} className="grid gap-1 py-4 sm:grid-cols-[14rem_1fr] sm:gap-6">
              <dt className="font-semibold text-ink">{t(`landing.selfHost.${option}.title`)}</dt>
              <dd className="text-ink-muted">{t(`landing.selfHost.${option}.body`)}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
