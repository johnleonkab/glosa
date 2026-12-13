import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DraftMovedError } from '../../core/github/drafts.ts';
import type { RepoRef } from '../../core/github/types.ts';
import { editFrontmatter, type FrontmatterEdit } from '../../core/markdown/frontmatter.ts';
import { readFrontmatterProperties } from '../../core/markdown/properties.ts';
import {
  fieldAt,
  fillMissing,
  governs,
  validate,
  type PropertiesSchema,
} from '../../core/markdown/schema.ts';
import { track } from '../../platform/web/analytics';
import { Button } from '../../ui/Button';
import { Notice } from '../../ui/Notice';
import { useDocumentsWrite, withFrontmatter, type FolderDocument } from './folder';

interface FixDialogProps {
  repo: RepoRef;
  branch: string;
  /** Path of the format. */
  format: string;
  /** What it governs, in words (for the version message). */
  scope: string;
  schema: PropertiesSchema;
  /** Documents that don't follow the format. */
  documents: FolderDocument[];
  /** Number of documents changed, or null when closed without changes. */
  onClose: (changed: number | null) => void;
}

/** What to do with a property the format doesn't have: drop it, or it is one of the format's. */
type Decision = { kind: 'delete' } | { kind: 'rename'; to: string } | { kind: 'keep' };

const keyOf = (path: readonly string[]) => path.join('\u0000');

/**
 * Brings a format's documents back to it in one version: missing properties are added
 * with their defaults; for each property the format doesn't have, the person says whether to
 * remove it or which property it really is (a rename made outside Glosa). Values of the wrong
 * kind are listed to fix by hand: guessing would change what people wrote.
 */
export function FixDialog(props: FixDialogProps) {
  const { repo, branch, format, scope, schema, documents, onClose } = props;
  const { t } = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const write = useDocumentsWrite(repo, branch);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    ref.current?.showModal();
  }, []);

  // Every property the format doesn't have, once, with how many documents use it.
  const extras = new Map<string, { path: string[]; count: number }>();
  const byHand: { path: string; issue: string }[] = [];
  for (const doc of documents) {
    if (!doc.data) {
      byHand.push({ path: doc.path, issue: t('format.unreadable') });
      continue;
    }
    for (const issue of validate(schema, doc.data)) {
      if (issue.kind === 'extra') {
        const entry = extras.get(keyOf(issue.path)) ?? { path: issue.path, count: 0 };
        entry.count += 1;
        extras.set(keyOf(issue.path), entry);
      } else if (issue.kind !== 'missing') {
        byHand.push({
          path: doc.path,
          issue: `${issue.path.join(' › ')} (${t(`properties.issue.${issue.kind}`)})`,
        });
      }
    }
  }
  const [decisions, setDecisions] = useState<Record<string, Decision>>({});

  /** Properties of the format next to an extra one, that it could really be. */
  const candidates = (path: string[]) => {
    const parent = path.slice(0, -1);
    const fields =
      parent.length === 0 ? schema.fields : (fieldAt(schema.fields, parent)?.fields ?? []);
    return fields.map((f) => f.key);
  };

  const apply = async () => {
    setBusy(true);
    setError(null);
    try {
      const { changed } = await write({
        format,
        message: t('commits.fixFormat', { folder: scope }),
        change: (doc) => {
          if (!governs(schema, format, doc.path) || !doc.data) return null;
          const first: FrontmatterEdit[] = [];
          for (const issue of validate(schema, doc.data)) {
            if (issue.kind !== 'extra') continue;
            const decision = decisions[keyOf(issue.path)] ?? { kind: 'keep' };
            if (decision.kind === 'delete') first.push({ kind: 'delete', path: issue.path });
            if (decision.kind === 'rename') {
              const target = [...issue.path.slice(0, -1), decision.to];
              // Only when the document doesn't already have that property.
              const free = validate(schema, doc.data).some(
                (i) => i.kind === 'missing' && keyOf(i.path) === keyOf(target),
              );
              if (free) first.push({ kind: 'rename', path: issue.path, to: decision.to });
            }
          }
          try {
            const step = editFrontmatter(doc.frontmatter, first);
            const read = readFrontmatterProperties(step);
            if (read.status !== 'ok') return null;
            const done = editFrontmatter(step, fillMissing(schema, read.data));
            return withFrontmatter(doc, done);
          } catch {
            return null;
          }
        },
      });
      track('properties_fixed', { documents: changed });
      onClose(changed);
    } catch (e) {
      setError(e instanceof DraftMovedError ? t('format.moved') : t('format.error'));
      setBusy(false);
    }
  };

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose(null);
      }}
      className="m-auto max-h-[calc(100vh-2rem)] w-[min(44rem,calc(100vw-2rem))] rounded-lg border border-rule-strong bg-paper-raised p-0 text-ink shadow-sheet backdrop:bg-ink/30"
    >
      <div className="flex max-h-[calc(100vh-2rem)] flex-col">
        <div className="border-b border-rule px-6 pb-4 pt-6">
          <h2 id={titleId} className="font-serif text-lede font-medium">
            {t('format.fixTitle')}
          </h2>
          <p className="mt-2 text-ink-muted">{t('format.fixIntro', { count: documents.length })}</p>
        </div>
        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-6 text-ui">
          {extras.size > 0 && (
            <section>
              <h3 className="text-meta font-semibold text-ink-muted">{t('format.extrasTitle')}</h3>
              <ul className="mt-2 divide-y divide-rule border-y border-rule">
                {[...extras.entries()].map(([key, { path, count }]) => {
                  const decision = decisions[key] ?? { kind: 'keep' };
                  const value =
                    decision.kind === 'rename' ? `rename:${decision.to}` : decision.kind;
                  return (
                    <li key={key} className="flex flex-wrap items-center gap-3 py-2">
                      <span className="min-w-0 flex-1">
                        <span className="font-mono text-meta text-ink">{path.join(' › ')}</span>
                        <span className="text-meta text-ink-faint">
                          {' · '}
                          {t('format.inDocuments', { count })}
                        </span>
                      </span>
                      <select
                        aria-label={t('format.decide', { name: path.join(' › ') })}
                        value={value}
                        onChange={(e) => {
                          const v = e.target.value;
                          setDecisions((all) => ({
                            ...all,
                            [key]: v.startsWith('rename:')
                              ? { kind: 'rename', to: v.slice('rename:'.length) }
                              : { kind: v === 'delete' ? 'delete' : 'keep' },
                          }));
                        }}
                        className="h-8 rounded-sm border border-rule-strong bg-paper px-1 text-ui"
                      >
                        <option value="keep">{t('format.decision.keep')}</option>
                        <option value="delete">{t('format.decision.delete')}</option>
                        {candidates(path).map((c) => (
                          <option key={c} value={`rename:${c}`}>
                            {t('format.decision.rename', { name: c })}
                          </option>
                        ))}
                      </select>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
          <p className="text-ink-muted">{t('format.fillNote')}</p>
          {byHand.length > 0 && (
            <section>
              <h3 className="text-meta font-semibold text-ink-muted">{t('format.byHand')}</h3>
              <ul className="mt-2 list-disc space-y-0.5 pl-5 text-meta text-ink-muted">
                {byHand.map((b, i) => (
                  <li key={i}>
                    <span className="text-ink">{b.path}</span> · {b.issue}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {error && <Notice tone="change">{error}</Notice>}
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-rule px-6 py-4">
          <Button
            variant="quiet"
            disabled={busy}
            onClick={() => {
              onClose(null);
            }}
          >
            {t('properties.cancel')}
          </Button>
          <Button variant="primary" disabled={busy} onClick={() => void apply()}>
            {busy ? t('format.saving') : t('format.fixApply')}
          </Button>
        </div>
      </div>
    </dialog>
  );
}
