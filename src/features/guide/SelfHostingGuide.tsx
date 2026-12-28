import type { ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { CodeBlock } from '../../ui/CodeBlock';
import { Notice } from '../../ui/Notice';
import { PublicFooter, PublicHeader } from '../landing/PublicChrome';

const REPO = 'https://github.com/johnleonkab/glosa';

/** GitHub's own field names, as they appear (in English) on github.com. */
const APP_FIELDS = [
  { field: 'GitHub App name', value: 'name' },
  { field: 'Homepage URL', value: 'homepage' },
  { field: 'Callback URL', value: 'callback' },
  { field: 'Expire user authorization tokens', value: 'on' },
  { field: 'Request user authorization (OAuth) during installation', value: 'off' },
  { field: 'Setup URL', value: 'setup' },
  { field: 'Redirect on update', value: 'on' },
  { field: 'Webhook → Active', value: 'off' },
] as const;

const PERMISSIONS = [
  { name: 'Contents', access: 'Read and write', why: 'contents' },
  { name: 'Issues', access: 'Read and write', why: 'issues' },
  { name: 'Pull requests', access: 'Read and write', why: 'pulls' },
  { name: 'Repository creation', access: 'Read and write', why: 'creation' },
  { name: 'Metadata', access: 'Read-only', why: 'metadata' },
] as const;

const VARIABLES = [
  { name: 'PUBLIC_URL', required: true },
  { name: 'SESSION_SECRET', required: true },
  { name: 'GITHUB_APP_CLIENT_ID', required: true },
  { name: 'GITHUB_APP_CLIENT_SECRET', required: true },
  { name: 'GITHUB_APP_SLUG', required: true },
  { name: 'GOOGLE_CLIENT_ID', required: false },
  { name: 'GOOGLE_CLIENT_SECRET', required: false },
  { name: 'GEMINI_API_KEY', required: false },
  { name: 'GEMINI_MODEL', required: false },
  { name: 'SOURCE_URL', required: false },
  { name: 'GLOSA_DOMAIN', required: false },
  { name: 'PORT', required: false },
  { name: 'VITE_PUBLIC_SITE_URL', required: false },
  { name: 'VITE_PUBLIC_POSTHOG_PROJECT_TOKEN', required: false },
  { name: 'VITE_PUBLIC_POSTHOG_HOST', required: false },
  { name: 'POSTHOG_PROJECT_TOKEN', required: false },
  { name: 'POSTHOG_HOST', required: false },
] as const;

function Step({
  n,
  id,
  title,
  children,
}: {
  n: number;
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className="grid gap-4 border-t border-rule py-12 md:grid-cols-[3rem_minmax(0,1fr)]"
    >
      <p aria-hidden="true" className="font-serif text-title text-ink-faint">
        {n}
      </p>
      <div className="min-w-0">
        <h2 id={id} className="font-serif text-title font-medium">
          {title}
        </h2>
        <div className="mt-4 space-y-4 text-ink-muted">{children}</div>
      </div>
    </section>
  );
}

function Table({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="overflow-x-auto rounded-md border border-rule">
      <table className="w-full border-collapse text-left text-ui">
        <thead className="bg-paper-sunken text-meta text-ink-muted">
          <tr>
            {head.map((h) => (
              <th key={h} scope="col" className="px-3 py-2 font-semibold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((cells, i) => (
            <tr key={i} className="border-t border-rule align-top">
              {cells.map((cell, j) => (
                <td key={j} className="px-3 py-2.5 text-ink">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** How to run your own Glosa: a public page, readable without signing in. */
export function SelfHostingGuide() {
  const { t } = useTranslation();
  const address = `https://<${t('guide.yourAddress')}>`;
  const mono = (text: string) => <code className="font-mono text-meta">{text}</code>;

  return (
    <div className="min-h-full bg-paper">
      <PublicHeader />

      <main className="mx-auto max-w-4xl px-6 pb-20 pt-8 md:px-10 lg:pt-14">
        <h1 className="font-serif text-[2.25rem] font-medium leading-tight tracking-[-0.01em] text-balance sm:text-[2.75rem]">
          {t('guide.title')}
        </h1>
        <p className="mt-5 max-w-[40rem] font-serif text-lede text-ink-muted">{t('guide.intro')}</p>

        <dl className="mt-8 grid gap-4 sm:grid-cols-3">
          {(['need', 'time', 'cost'] as const).map((key) => (
            <div key={key} className="border-l-2 border-rule-strong pl-3">
              <dt className="text-meta font-semibold text-ink-muted">
                {t(`guide.facts.${key}.title`)}
              </dt>
              <dd className="mt-1 text-ink">{t(`guide.facts.${key}.body`)}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-14">
          <Step n={1} id="step-app" title={t('guide.app.title')}>
            <p>
              <Trans
                i18nKey="guide.app.body"
                components={[
                  // eslint-disable-next-line jsx-a11y/anchor-has-content -- text comes from the translation
                  <a
                    key="new"
                    href="https://github.com/settings/apps/new"
                    target="_blank"
                    rel="noreferrer"
                    className="text-lapis underline underline-offset-2"
                  />,
                ]}
              />
            </p>
            <Table
              head={[t('guide.app.field'), t('guide.app.value')]}
              rows={APP_FIELDS.map((f) => [
                f.field,
                f.value === 'homepage'
                  ? mono(address)
                  : f.value === 'callback'
                    ? mono(`${address}/auth/github/callback`)
                    : f.value === 'setup'
                      ? mono(`${address}/`)
                      : t(`guide.app.values.${f.value}`),
              ])}
            />
            <p className="text-ink">{t('guide.app.permissionsTitle')}</p>
            <Table
              head={[t('guide.app.permission'), t('guide.app.access'), t('guide.app.why')]}
              rows={PERMISSIONS.map((p) => [p.name, p.access, t(`guide.app.reasons.${p.why}`)])}
            />
            <p>{t('guide.app.after')}</p>
            <p>{t('guide.app.localhost')}</p>
          </Step>

          <Step n={2} id="step-google" title={t('guide.google.title')}>
            <p>{t('guide.google.body')}</p>
            <p>
              {t('guide.google.redirect')} {mono(`${address}/auth/google/callback`)}
            </p>
          </Step>

          <Step n={3} id="step-env" title={t('guide.env.title')}>
            <p>{t('guide.env.body')}</p>
            <CodeBlock
              label={t('guide.env.secretLabel')}
              code={`node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`}
            />
            <Table
              head={[t('guide.env.variable'), t('guide.env.what')]}
              rows={VARIABLES.map((v) => [
                <span key="n" className="flex flex-col gap-0.5">
                  <code className="font-mono text-meta text-ink">{v.name}</code>
                  {!v.required && (
                    <span className="text-meta text-ink-muted">{t('guide.env.optional')}</span>
                  )}
                </span>,
                <span key="w" className="text-ink-muted">
                  {t(`guide.env.vars.${v.name}`)}
                </span>,
              ])}
            />
          </Step>

          <Step n={4} id="step-run" title={t('guide.run.title')}>
            <p>{t('guide.run.body')}</p>

            <h3 className="pt-4 font-serif text-lede font-medium text-ink">
              {t('guide.run.cloudflare.title')}
            </h3>
            <p>{t('guide.run.cloudflare.body')}</p>
            <CodeBlock
              code={`git clone ${REPO}.git\ncd glosa && npm install\ncp .env.example .env   # ${t('guide.run.fillIn')}\nnpx wrangler login\nnpm run deploy:cloudflare\nnode scripts/cloudflare-secrets.mjs https://glosa.<${t('guide.run.cloudflare.subdomain')}>.workers.dev`}
            />
            <Notice>{t('guide.run.cloudflare.spain')}</Notice>

            <h3 className="pt-4 font-serif text-lede font-medium text-ink">
              {t('guide.run.vps.title')}
            </h3>
            <p>{t('guide.run.vps.body')}</p>
            <CodeBlock
              code={`curl -fsSL https://raw.githubusercontent.com/johnleonkab/glosa/main/deploy/setup-server.sh | sh\ncd /opt/glosa && cp .env.example .env   # ${t('guide.run.fillIn')}\ndocker compose -f compose.prod.yaml up -d --build`}
            />
            <p>{t('guide.run.vps.domain')}</p>

            <h3 className="pt-4 font-serif text-lede font-medium text-ink">
              {t('guide.run.local.title')}
            </h3>
            <p>{t('guide.run.local.body')}</p>
            <CodeBlock
              code={`git clone ${REPO}.git\ncd glosa && npm install\ncp .env.example .env   # ${t('guide.run.fillIn')}\nnpm run dev`}
            />
          </Step>

          <Step n={5} id="step-check" title={t('guide.check.title')}>
            <p>{t('guide.check.body')}</p>
            <ul className="list-disc space-y-1 pl-5">
              <li>{t('guide.check.item1')}</li>
              <li>{t('guide.check.item2')}</li>
              <li>{t('guide.check.item3')}</li>
            </ul>
          </Step>

          <section aria-labelledby="license" className="border-t border-rule py-12">
            <h2 id="license" className="font-serif text-title font-medium">
              {t('guide.license.title')}
            </h2>
            <p className="mt-4 max-w-[40rem] text-ink-muted">{t('guide.license.body')}</p>
            <p className="mt-4 text-ink-muted">
              <Trans
                i18nKey="guide.license.more"
                components={[
                  // eslint-disable-next-line jsx-a11y/anchor-has-content -- text comes from the translation
                  <a
                    key="docs"
                    href={`${REPO}/blob/main/docs/self-hosting.md`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-lapis underline underline-offset-2"
                  />,
                ]}
              />
            </p>
          </section>
        </div>
      </main>

      <PublicFooter />
    </div>
  );
}
