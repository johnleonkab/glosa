import { useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  readFrontmatterProperties,
  type Property,
  type PropertyValue,
} from '../../core/markdown/properties.ts';
import { Notice } from '../../ui/Notice';

/**
 * Frontmatter shown as properties (name + value), like the facts printed at the head of a page.
 * Read-only for now; the raw text stays one click away.
 */
export function DocumentProperties({ frontmatter }: { frontmatter: string }) {
  const { t } = useTranslation();
  const parsed = useMemo(() => readFrontmatterProperties(frontmatter), [frontmatter]);
  const [showRaw, setShowRaw] = useState(false);
  const headingId = useId();
  const raw = frontmatter.trim();

  return (
    <section aria-labelledby={headingId} className="mx-auto mt-8 max-w-[68ch] px-6 text-ui">
      <div className="flex items-baseline justify-between gap-4 border-b border-rule pb-1.5">
        <h2 id={headingId} className="font-mono text-meta uppercase tracking-wide text-ink-faint">
          {t('properties.title')}
        </h2>
        {parsed.status === 'ok' && (
          <button
            type="button"
            aria-pressed={showRaw}
            onClick={() => {
              setShowRaw((v) => !v);
            }}
            className="rounded-sm px-1 font-mono text-meta text-ink-faint hover:text-ink"
          >
            {showRaw ? t('properties.showProperties') : t('properties.showSource')}
          </button>
        )}
      </div>

      {parsed.status === 'invalid' && (
        <div className="mt-3">
          <Notice tone="change">{t('properties.invalid')}</Notice>
        </div>
      )}

      {parsed.status === 'ok' && !showRaw ? (
        parsed.properties.length > 0 ? (
          <PropertyList properties={parsed.properties} />
        ) : (
          <p className="mt-3 text-ink-faint">{t('properties.empty')}</p>
        )
      ) : (
        <pre className="mt-3 overflow-x-auto font-mono text-meta leading-relaxed text-ink-muted">
          {raw}
        </pre>
      )}
    </section>
  );
}

function PropertyList({ properties }: { properties: Property[] }) {
  return (
    <dl className="mt-1 grid grid-cols-[minmax(6rem,max-content)_1fr] gap-x-6">
      {properties.map((p) => (
        <div key={p.key} className="contents">
          <dt className="truncate border-b border-rule/60 py-1.5 font-mono text-meta leading-5 text-ink-faint">
            {p.key}
          </dt>
          <dd className="min-w-0 border-b border-rule/60 py-1.5 text-ink">
            <Value value={p.value} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

function Value({ value }: { value: PropertyValue }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.resolvedLanguage;

  switch (value.kind) {
    case 'empty':
      return <span className="text-ink-faint">—</span>;
    case 'text':
      return <span className="break-words">{value.value}</span>;
    case 'url':
      return (
        <a
          href={value.value}
          target="_blank"
          rel="noreferrer"
          className="break-all text-lapis underline decoration-1 underline-offset-2"
        >
          {value.value}
        </a>
      );
    case 'number':
      return (
        <span className="tabular-nums">{new Intl.NumberFormat(lang).format(value.value)}</span>
      );
    case 'boolean':
      return <span>{value.value ? t('properties.yes') : t('properties.no')}</span>;
    case 'date': {
      const date = new Date(value.hasTime ? value.value : `${value.value}T00:00:00`);
      const fmt = new Intl.DateTimeFormat(lang, {
        dateStyle: 'long',
        ...(value.hasTime ? { timeStyle: 'short' } : {}),
      });
      return (
        <time dateTime={value.value} title={value.value}>
          {fmt.format(date)}
        </time>
      );
    }
    case 'list': {
      const simple = value.items.every((item) => item.kind !== 'list' && item.kind !== 'object');
      if (value.items.length === 0) return <span className="text-ink-faint">—</span>;
      return simple ? (
        <ul className="flex flex-wrap gap-1.5">
          {value.items.map((item, i) => (
            <li
              key={i}
              className="rounded-sm border border-rule-strong px-1.5 text-meta leading-5 text-ink-muted"
            >
              <Value value={item} />
            </li>
          ))}
        </ul>
      ) : (
        <ol className="space-y-2 border-l border-rule pl-3">
          {value.items.map((item, i) => (
            <li key={i}>
              <Value value={item} />
            </li>
          ))}
        </ol>
      );
    }
    case 'object':
      return (
        <div className="border-l border-rule pl-3">
          <PropertyList properties={value.entries} />
        </div>
      );
  }
}
