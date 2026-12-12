import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink, useNavigate, useParams } from 'react-router';
import { ChevronIcon } from '../../ui/icons';
import { SourceLink } from '../../ui/SourceLink';
import { AppHeader } from '../workspace/AppHeader';
import { AccountSection } from './AccountSection';
import { PreferencesSection } from './PreferencesSection';

const SECTIONS = ['account', 'preferences'] as const;
type Section = (typeof SECTIONS)[number];

const isSection = (value: string | undefined): value is Section =>
  SECTIONS.includes(value as Section);

/** Settings, laid out like an editor's: sections on the left, rows of settings on the right. */
export function SettingsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { section } = useParams();
  const active: Section = isSection(section) ? section : 'account';

  const goBack = () => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (idx > 0) void navigate(-1);
    else void navigate('/');
  };

  // Escape leaves settings, like closing a panel.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.querySelector('dialog[open]')) goBack();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  });

  const labels: Record<Section, string> = {
    account: t('settings.nav.account'),
    preferences: t('settings.nav.preferences'),
  };

  return (
    <div className="flex h-full flex-col bg-paper">
      <AppHeader />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto grid max-w-5xl gap-8 px-6 py-8 md:grid-cols-[13rem_minmax(0,1fr)] md:gap-12 md:py-12">
          <nav aria-label={t('settings.title')}>
            <button
              type="button"
              onClick={goBack}
              className="mb-6 flex items-center gap-1 rounded-sm px-1 text-meta text-ink-muted hover:text-ink"
            >
              <ChevronIcon width={14} height={14} className="rotate-180" />
              {t('common.back')}
            </button>
            <h1 className="mb-3 px-2 text-meta font-semibold text-ink-muted">
              {t('settings.title')}
            </h1>
            <ul className="flex gap-1 md:flex-col">
              {SECTIONS.map((id) => (
                <li key={id}>
                  <NavLink
                    to={`/settings/${id}`}
                    replace
                    aria-current={id === active ? 'page' : undefined}
                    className={[
                      'block rounded-sm px-2 py-1.5 text-ui',
                      id === active
                        ? 'bg-paper-sunken font-medium text-ink'
                        : 'text-ink-muted hover:bg-paper-sunken hover:text-ink',
                    ].join(' ')}
                  >
                    {labels[id]}
                  </NavLink>
                </li>
              ))}
            </ul>
            <p className="mt-8 px-2 text-meta text-ink-muted">
              {t('settings.license')}
              <br />
              <SourceLink />
            </p>
          </nav>

          <main className="max-w-2xl">
            {active === 'account' ? <AccountSection /> : <PreferencesSection />}
          </main>
        </div>
      </div>
    </div>
  );
}
