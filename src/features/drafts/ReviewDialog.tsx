import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useComparison, useDraftList, useVersionFiles } from '../../app/queries';
import type { RepoRef } from '../../core/github/types.ts';
import type { Resolution } from '../../core/markdown/merge.ts';
import { Button } from '../../ui/Button';
import { buttonClass } from '../../ui/button-class';
import { BringIcon, ExternalIcon, PublishIcon } from '../../ui/icons';
import { Loading } from '../../ui/Loading';
import { Notice } from '../../ui/Notice';
import { relativeTime } from '../comments/time';
import { displayLogin } from '../comments/people';
import { ResolveDialog } from '../editor/ResolveDialog';
import { FormatBadge } from '../properties/FormatBadge';
import { FileChanges } from './FileChanges';
import { useDraftName } from './labels';
import { CombineError, useCombine, type CombineOutcome } from './useCombine';

interface ReviewDialogProps {
  repo: RepoRef;
  /** Draft whose changes are reviewed. */
  source: string;
  /** Draft that would receive them. */
  target: string;
  defaultBranch: string;
  currentBranch: string;
  onClose: () => void;
  onOpenDraft: (name: string) => void;
}

type State =
  | { kind: 'idle' }
  | { kind: 'working' }
  | { kind: 'finished'; outcome: Exclude<CombineOutcome, { kind: 'choices' }> }
  | { kind: 'choosing'; outcome: Extract<CombineOutcome, { kind: 'choices' }>; busy: boolean }
  | { kind: 'error'; reason: CombineError['reason'] };

/**
 * What one draft has that another lacks, file by file and paragraph by paragraph, with the action
 * that brings it over: "Bring to …", "Publish" or, for a protected published version, a proposal.
 */
export function ReviewDialog(props: ReviewDialogProps) {
  const { repo, source, target, defaultBranch, currentBranch, onClose, onOpenDraft } = props;
  const { t, i18n } = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const nameOf = useDraftName(defaultBranch);
  const sourceName = nameOf(source);
  const targetName = nameOf(target);

  const drafts = useDraftList(repo).data;
  const sourceDraft = drafts?.find((d) => d.name === source);
  const targetDraft = drafts?.find((d) => d.name === target);
  const comparison = useComparison(repo, target, source);
  const baseFiles = useVersionFiles(repo, comparison.data?.mergeBase);
  const headFiles = useVersionFiles(repo, sourceDraft?.head);
  const combine = useCombine(repo);

  const [selected, setSelected] = useState<string | null>(null);
  const [state, setState] = useState<State>({ kind: 'idle' });

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  const files = comparison.data?.files ?? [];
  const current = files.find((f) => f.path === selected) ?? files[0];
  const publishing = target === defaultBranch;
  const propose = publishing && (targetDraft?.protected ?? false);
  const working = state.kind === 'working' || (state.kind === 'choosing' && state.busy);

  const settle = (outcome: CombineOutcome) => {
    setState(
      outcome.kind === 'choices'
        ? { kind: 'choosing', outcome, busy: false }
        : { kind: 'finished', outcome },
    );
  };
  const fail = (error: unknown) => {
    setState({ kind: 'error', reason: error instanceof CombineError ? error.reason : 'failed' });
  };

  const start = () => {
    setState({ kind: 'working' });
    combine({ source, target, sourceName, targetName, propose }).then(settle, fail);
  };

  const finish = (resolutions: Resolution[][]) => {
    if (state.kind !== 'choosing') return;
    setState({ ...state, busy: true });
    state.outcome.finish(resolutions).then(settle, fail);
  };

  const actionLabel = propose
    ? t('review.propose')
    : publishing
      ? t('review.publish')
      : t('review.bring', { target: targetName });

  const author = comparison.data?.lastAuthor;
  const finished = state.kind === 'finished' ? state.outcome : null;

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        if (!working) onClose();
      }}
      className="m-auto flex h-[calc(100vh-2rem)] w-[min(72rem,calc(100vw-2rem))] flex-col rounded-lg border border-rule-strong bg-paper-raised p-0 text-ink shadow-sheet backdrop:bg-ink/30"
    >
      <div className="border-b border-rule px-6 pb-4 pt-6">
        <h2 id={titleId} className="font-serif text-lede font-medium">
          {t('review.title', { name: sourceName })}
        </h2>
        <p className="mt-1 text-meta text-ink-muted">
          {t('review.against', { target: targetName })}
          {author && comparison.data?.lastDate && (
            <>
              {' · '}
              {t('review.lastBy', {
                name: author.login ? displayLogin(author.login) : author.name,
                when: relativeTime(comparison.data.lastDate, i18n.language),
              })}
            </>
          )}
        </p>
      </div>

      <div className="grid min-h-0 flex-1 md:grid-cols-[18rem_1fr]">
        <nav
          aria-label={t('review.filesLabel')}
          className="min-h-0 overflow-y-auto border-b border-rule bg-paper-sunken py-2 md:border-b-0 md:border-r"
        >
          {comparison.isPending && (
            <div className="px-4">
              <Loading />
            </div>
          )}
          {comparison.isError && (
            <div className="px-4">
              <Notice tone="change">{t('review.loadError')}</Notice>
            </div>
          )}
          {comparison.data && files.length === 0 && (
            <p className="px-4 text-meta text-ink-faint">
              {t('review.nothingToBring', { target: targetName })}
            </p>
          )}
          <ul>
            {files.map((f) => (
              <li key={f.path}>
                <button
                  type="button"
                  aria-current={f.path === current?.path ? 'true' : undefined}
                  onClick={() => {
                    setSelected(f.path);
                  }}
                  className="focus-inset flex w-full flex-col items-start px-4 py-1.5 text-left transition-colors duration-100 hover:bg-paper aria-[current]:bg-note-wash"
                >
                  <span className="w-full truncate text-ui text-ink">{f.path}</span>
                  <span className="text-meta text-ink-faint">
                    {f.change === 'renamed'
                      ? t('review.change.renamed', { from: f.previousPath ?? '' })
                      : t(`review.change.${f.change}`)}
                  </span>
                  <FormatBadge repo={repo} files={headFiles.data?.files} path={f.path} />
                </button>
              </li>
            ))}
          </ul>
        </nav>

        <section className="min-h-0 overflow-y-auto px-6 py-5" aria-label={current?.path}>
          {current && baseFiles.data && headFiles.data ? (
            <FileChanges
              key={current.path}
              repo={repo}
              file={current}
              before={baseFiles.data.files.get(current.previousPath ?? current.path)}
              after={headFiles.data.files.get(current.path)}
            />
          ) : (
            current && <Loading />
          )}
        </section>
      </div>

      <div className="space-y-3 border-t border-rule px-6 py-4">
        {finished?.kind === 'done' && (
          <Notice>{t('review.done', { name: sourceName, target: targetName })}</Notice>
        )}
        {finished?.kind === 'nothing' && (
          <Notice>{t('review.nothing', { target: targetName })}</Notice>
        )}
        {finished?.kind === 'proposal' && (
          <Notice
            action={
              <a
                href={finished.url}
                target="_blank"
                rel="noreferrer"
                className={buttonClass('outline', '', 'sm')}
              >
                {t('review.viewProposal')}
                <ExternalIcon />
              </a>
            }
          >
            {t('review.proposal')}
          </Notice>
        )}
        {state.kind === 'error' && (
          <Notice tone="change">{t(`review.error.${state.reason}`, { target: targetName })}</Notice>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2">
          {source !== currentBranch && (
            <Button
              variant="quiet"
              className="mr-auto"
              disabled={working}
              onClick={() => {
                onOpenDraft(source);
              }}
            >
              {t('review.openDraft')}
            </Button>
          )}
          {finished && target !== currentBranch && finished.kind !== 'proposal' && (
            <Button
              variant="outline"
              onClick={() => {
                onOpenDraft(target);
              }}
            >
              {t('review.goTo', { target: targetName })}
            </Button>
          )}
          <Button variant={finished ? 'primary' : 'quiet'} disabled={working} onClick={onClose}>
            {t('review.close')}
          </Button>
          {!finished && (
            <Button
              variant="primary"
              disabled={working || !comparison.data || files.length === 0}
              onClick={start}
            >
              {!working && (publishing ? <PublishIcon /> : <BringIcon />)}
              {working ? t('review.working') : actionLabel}
            </Button>
          )}
        </div>
      </div>

      {state.kind === 'choosing' && (
        <ResolveDialog
          open
          mineLabel={targetName}
          theirsLabel={sourceName}
          body={t('review.choicesBody', { name: sourceName, target: targetName })}
          items={state.outcome.items}
          showPaths
          busy={state.busy}
          onCancel={() => {
            setState({ kind: 'idle' });
          }}
          onApply={finish}
        />
      )}
    </dialog>
  );
}
