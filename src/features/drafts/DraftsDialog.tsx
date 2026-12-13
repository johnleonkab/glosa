import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { usePlatform } from '../../app/platform-context';
import { queryKeys, useComparison, useDraftList, useSession } from '../../app/queries';
import {
  createDraft,
  deleteDraft,
  draftOwner,
  newDraftName,
  type Draft,
} from '../../core/github/drafts.ts';
import type { RepoRef } from '../../core/github/types.ts';
import { track } from '../../platform/web/analytics';
import { Button } from '../../ui/Button';
import { BringIcon, PlusIcon, ReviewIcon } from '../../ui/icons';
import { Loading } from '../../ui/Loading';
import { Notice } from '../../ui/Notice';
import { displayLogin } from '../comments/people';
import { relativeTime } from '../comments/time';
import { useDraftName } from './labels';

interface DraftsDialogProps {
  open: boolean;
  repo: RepoRef;
  currentBranch: string;
  defaultBranch: string;
  onClose: () => void;
  onOpen: (name: string) => void;
  /** Review what `source` has that `target` lacks. */
  onReview: (source: string, target: string) => void;
}

/** Every draft of the space: open one, review its changes, bring them over, create a new one. */
export function DraftsDialog(props: DraftsDialogProps) {
  const { open, repo, currentBranch, defaultBranch, onClose, onOpen, onReview } = props;
  const { t } = useTranslation();
  const { github } = usePlatform();
  const queryClient = useQueryClient();
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const login = useSession().data?.github?.login ?? '';
  const drafts = useDraftList(repo, open);
  const [title, setTitle] = useState('');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setTitle('');
      setError(null);
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const all = drafts.data ?? [];
  const published = all.find((d) => d.name === defaultBranch);
  const others = all.filter((d) => d.name !== defaultBranch);
  const groups: { key: string; label: string; items: Draft[] }[] = [
    {
      key: 'yours',
      label: t('drafts.yours'),
      items: others.filter((d) => {
        const owner = draftOwner(d.name);
        return owner.kind === 'person' && owner.login.toLowerCase() === login.toLowerCase();
      }),
    },
    {
      key: 'claude',
      label: t('drafts.claude'),
      items: others.filter((d) => draftOwner(d.name).kind === 'claude'),
    },
    {
      key: 'others',
      label: t('drafts.others'),
      items: others.filter((d) => {
        const owner = draftOwner(d.name);
        return (
          owner.kind === 'unknown' ||
          (owner.kind === 'person' && owner.login.toLowerCase() !== login.toLowerCase())
        );
      }),
    },
  ];

  const create = async () => {
    const from = all.find((d) => d.name === currentBranch)?.head;
    if (!title.trim() || !from || !login) return;
    setCreating(true);
    setError(null);
    try {
      const name = newDraftName(
        login,
        title,
        all.map((d) => d.name),
      );
      await createDraft(github, repo, { name, from });
      track('draft_created');
      await queryClient.invalidateQueries({ queryKey: queryKeys.branches(repo) });
      onOpen(name);
    } catch {
      setError(t('drafts.new.error'));
    } finally {
      setCreating(false);
    }
  };

  return (
    <dialog
      ref={ref}
      aria-labelledby={`${id}-title`}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="m-auto max-h-[calc(100vh-2rem)] w-[min(44rem,calc(100vw-2rem))] rounded-lg border border-rule-strong bg-paper-raised p-0 text-ink shadow-sheet backdrop:bg-ink/30"
    >
      <div className="flex max-h-[calc(100vh-2rem)] flex-col">
        <div className="border-b border-rule px-6 pb-4 pt-6">
          <h2 id={`${id}-title`} className="font-serif text-lede font-medium">
            {t('drafts.title')}
          </h2>
          <p className="mt-2 text-ink-muted">{t('drafts.intro')}</p>
          <form
            className="mt-4 flex flex-wrap items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void create();
            }}
          >
            <div className="min-w-48 flex-1">
              <label htmlFor={`${id}-new`} className="block text-meta font-medium">
                {t('drafts.new.label')}
              </label>
              <input
                id={`${id}-new`}
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                }}
                aria-describedby={`${id}-new-hint`}
                className="mt-1 h-9 w-full rounded-sm border border-rule-strong bg-paper px-3 text-ui"
              />
            </div>
            <Button type="submit" variant="outline" disabled={creating || !title.trim()}>
              <PlusIcon />
              {creating ? t('drafts.new.creating') : t('drafts.new.create')}
            </Button>
            <p id={`${id}-new-hint`} className="w-full text-meta text-ink-faint">
              {t('drafts.new.hint')}
            </p>
          </form>
          {error && (
            <div className="mt-2">
              <Notice tone="change">{error}</Notice>
            </div>
          )}
        </div>

        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-6">
          {drafts.isPending && <Loading />}
          {drafts.isError && <Notice tone="change">{t('drafts.loadError')}</Notice>}
          {published && (
            <DraftRow
              repo={repo}
              draft={published}
              currentBranch={currentBranch}
              defaultBranch={defaultBranch}
              onOpen={onOpen}
              onReview={onReview}
            />
          )}
          {groups.map(
            (group) =>
              group.items.length > 0 && (
                <section key={group.key} aria-labelledby={`${id}-${group.key}`}>
                  <h3
                    id={`${id}-${group.key}`}
                    className="mb-2 text-meta font-semibold text-ink-muted"
                  >
                    {group.label}
                  </h3>
                  <ul className="divide-y divide-rule border-y border-rule">
                    {group.items.map((d) => (
                      <li key={d.name}>
                        <DraftRow
                          repo={repo}
                          draft={d}
                          currentBranch={currentBranch}
                          defaultBranch={defaultBranch}
                          onOpen={onOpen}
                          onReview={onReview}
                        />
                      </li>
                    ))}
                  </ul>
                </section>
              ),
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-rule px-6 py-4">
          <Button variant="quiet" onClick={onClose}>
            {t('drafts.close')}
          </Button>
        </div>
      </div>
    </dialog>
  );
}

function DraftRow(props: {
  repo: RepoRef;
  draft: Draft;
  currentBranch: string;
  defaultBranch: string;
  onOpen: (name: string) => void;
  onReview: (source: string, target: string) => void;
}) {
  const { repo, draft, currentBranch, defaultBranch, onOpen, onReview } = props;
  const { t, i18n } = useTranslation();
  const { github } = usePlatform();
  const queryClient = useQueryClient();
  const nameOf = useDraftName(defaultBranch);
  const isDefault = draft.name === defaultBranch;
  const isCurrent = draft.name === currentBranch;
  const comparison = useComparison(repo, isDefault ? undefined : defaultBranch, draft.name).data;
  const [removing, setRemoving] = useState(false);

  const author = comparison?.lastAuthor;
  const details = [
    author && comparison.lastDate
      ? t('drafts.by', {
          name: author.login ? displayLogin(author.login) : author.name,
          when: relativeTime(comparison.lastDate, i18n.language),
        })
      : null,
    comparison
      ? comparison.ahead === 0
        ? t('drafts.status.allPublished')
        : t('drafts.status.ahead', { count: comparison.ahead })
      : null,
    comparison && comparison.behind > 0
      ? t('drafts.status.behind', { count: comparison.behind })
      : null,
  ].filter((d): d is string => d !== null);

  const remove = async () => {
    setRemoving(true);
    try {
      await deleteDraft(github, repo, draft.name);
      track('draft_deleted');
      await queryClient.invalidateQueries({ queryKey: queryKeys.branches(repo) });
    } finally {
      setRemoving(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2 text-ui">
          <span className="truncate font-medium text-ink">{nameOf(draft.name)}</span>
          {isCurrent && (
            <span className="shrink-0 rounded-sm border border-note px-1.5 text-meta text-ink-muted">
              {t('drafts.here')}
            </span>
          )}
        </p>
        {details.length > 0 && <p className="text-meta text-ink-faint">{details.join(' · ')}</p>}
      </div>
      <div className="flex shrink-0 flex-wrap gap-1">
        {!isCurrent && (
          <Button
            variant="quiet"
            onClick={() => {
              onOpen(draft.name);
            }}
          >
            {t('drafts.open')}
          </Button>
        )}
        {isCurrent && !isDefault && comparison && comparison.behind > 0 && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              onReview(defaultBranch, draft.name);
            }}
          >
            <BringIcon width={14} height={14} />
            {t('drafts.update')}
          </Button>
        )}
        {!isDefault && comparison && comparison.ahead > 0 && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              onReview(draft.name, isCurrent ? defaultBranch : currentBranch);
            }}
          >
            <ReviewIcon width={14} height={14} />
            {isCurrent ? t('drafts.reviewPublish') : t('drafts.review')}
          </Button>
        )}
        {!isDefault && !isCurrent && comparison?.ahead === 0 && (
          <Button variant="quiet" disabled={removing} onClick={() => void remove()}>
            {t('drafts.remove')}
          </Button>
        )}
      </div>
    </div>
  );
}
