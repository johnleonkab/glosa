import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { useComparison, useDraftList, useRepo } from '../../app/queries';
import { draftOwner, linkedDraft } from '../../core/github/drafts.ts';
import type { RepoRef } from '../../core/github/types.ts';
import { Button } from '../../ui/Button';
import { ReviewIcon } from '../../ui/icons';

/**
 * Under a comment that links to a draft (Claude replies with one when it changed files): what the
 * draft holds and a way to review it and bring it over.
 */
export function DraftLinkCard({ repo, text }: { repo: RepoRef; text: string }) {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const name = linkedDraft(text, repo);
  const defaultBranch = useRepo(repo).data?.defaultBranch;
  const exists = useDraftList(repo, name !== null).data?.some((d) => d.name === name) ?? false;
  const comparison = useComparison(
    repo,
    exists ? defaultBranch : undefined,
    name ?? undefined,
  ).data;
  if (!name || !exists) return null;

  const byClaude = draftOwner(name).kind === 'claude';
  const count = comparison?.files.length;
  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 border-l-2 border-note py-1 pl-3">
      <p className="min-w-0 flex-1 text-meta text-ink-muted">
        {count === undefined
          ? t(byClaude ? 'drafts.card.claude' : 'drafts.card.someone')
          : count === 0
            ? t('drafts.card.published')
            : t(byClaude ? 'drafts.card.claudeFiles' : 'drafts.card.someoneFiles', { count })}
      </p>
      {count !== 0 && (
        <Button
          variant="outline"
          size="xs"
          onClick={() => {
            const next = new URLSearchParams(params);
            next.set('review', name);
            next.delete('into');
            setParams(next);
          }}
        >
          <ReviewIcon width={14} height={14} />
          {t('drafts.review')}
        </Button>
      )}
    </div>
  );
}
