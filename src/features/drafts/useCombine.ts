import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { usePlatform } from '../../app/platform-context';
import { queryKeys } from '../../app/queries';
import { getBranchHead, getFile } from '../../core/github/api.ts';
import {
  commitCombination,
  compareDrafts,
  DraftMovedError,
  getFiles,
  mergeDrafts,
  openProposal,
  planCombine,
  type FileEntry,
  type FileWrite,
} from '../../core/github/drafts.ts';
import type { FileContent, RepoRef } from '../../core/github/types.ts';
import { fileKind } from '../../core/files.ts';

/** Files merged part by part; anything else is chosen as a whole. */
export const isTextFile = (path: string) =>
  fileKind(path) === 'markdown' || fileKind(path) === 'text';
import { mergeDocument, resolveDocument, type Resolution } from '../../core/markdown/merge.ts';
import { track } from '../../platform/web/analytics';
import type { ResolveItem } from '../editor/ResolveDialog';

export type CombineOutcome =
  /** The target draft now has the other draft's changes. */
  | { kind: 'done' }
  /** It already had them. */
  | { kind: 'nothing' }
  /** The published version is protected: a publish proposal was opened instead. */
  | { kind: 'proposal'; url: string }
  /** Both drafts changed the same parts: the person chooses, then `finish` writes the result. */
  | {
      kind: 'choices';
      items: ResolveItem[];
      finish: (resolutions: Resolution[][]) => Promise<CombineOutcome>;
    };

export class CombineError extends Error {
  /** moved: someone saved meanwhile. truncated: the space is too big to list. */
  readonly reason: 'moved' | 'truncated' | 'failed';
  constructor(reason: CombineError['reason'], cause?: unknown) {
    super(`Could not combine drafts: ${reason}`, { cause });
    this.name = 'CombineError';
    this.reason = reason;
  }
}

export interface CombineRequest {
  /** Draft the changes come from. */
  source: string;
  /** Draft that receives them. */
  target: string;
  /** Names as people read them, for the version message. */
  sourceName: string;
  targetName: string;
  /** Open a publish proposal instead of writing to the target (protected published version). */
  propose: boolean;
}

/**
 * Brings one draft's changes into another. GitHub combines them when it can; otherwise Glosa
 * combines document by document, paragraph by paragraph, and asks only about parts both changed.
 * The result is one version with both drafts as parents, so GitHub knows they were combined.
 */
export function useCombine(repo: RepoRef) {
  const { github } = usePlatform();
  const queryClient = useQueryClient();
  const { t } = useTranslation();

  const refresh = async (target: string) => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.branches(repo) }),
      queryClient.invalidateQueries({ queryKey: ['compare', repo.owner, repo.repo] }),
      queryClient.invalidateQueries({ queryKey: queryKeys.head(repo, target) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.tree(repo, target) }),
    ]);
  };

  const files = (sha: string) =>
    queryClient.query({
      queryKey: queryKeys.files(repo, sha),
      queryFn: () => getFiles(github, repo, sha),
      staleTime: Infinity,
    });

  const text = async (path: string, entry: FileEntry | null): Promise<string> => {
    if (!entry) return '';
    const content = await queryClient.query<FileContent>({
      queryKey: queryKeys.blob(repo, entry.sha),
      queryFn: () => getFile(github, repo, path, entry.sha),
      staleTime: Infinity,
    });
    return content.kind === 'text' ? content.text : '';
  };

  const run = async (request: CombineRequest): Promise<CombineOutcome> => {
    const { source, target, sourceName, targetName } = request;
    const message = t('commits.bring', { from: sourceName, to: targetName });

    if (request.propose) {
      const url = await openProposal(github, repo, {
        base: target,
        head: source,
        title: t('review.proposalTitle', { name: sourceName }),
        body: t('review.proposalBody'),
      });
      track('proposal_opened');
      return { kind: 'proposal', url };
    }

    const merged = await mergeDrafts(github, repo, { target, source, message });
    if (merged !== 'conflict') {
      await refresh(target);
      track('drafts_combined', { by: 'github' });
      return { kind: merged === 'merged' ? 'done' : 'nothing' };
    }

    const [targetHead, sourceHead] = await Promise.all([
      getBranchHead(github, repo, target),
      getBranchHead(github, repo, source),
    ]);
    if (!targetHead || !sourceHead) throw new CombineError('failed');
    const { mergeBase } = await compareDrafts(github, repo, targetHead, sourceHead);
    const [base, mine, theirs] = await Promise.all([
      files(mergeBase),
      files(targetHead),
      files(sourceHead),
    ]);
    if (base.truncated || mine.truncated || theirs.truncated) throw new CombineError('truncated');

    const writes: FileWrite[] = [];
    const items: ResolveItem[] = [];
    /** For each item, how to write each possible decision. */
    const pending: { mine: FileEntry | null; theirs: FileEntry | null }[] = [];

    for (const plan of planCombine(base.files, mine.files, theirs.files)) {
      if (plan.kind === 'take') {
        writes.push({
          path: plan.path,
          mode: plan.entry?.mode ?? '100644',
          sha: plan.entry?.sha ?? null,
        });
        continue;
      }
      if (plan.mine && plan.theirs && isTextFile(plan.path)) {
        const [b, m, th] = await Promise.all([
          text(plan.path, plan.base),
          text(plan.path, plan.mine),
          text(plan.path, plan.theirs),
        ]);
        const outcome = mergeDocument(b, m, th);
        if (outcome.kind === 'combined') {
          writes.push({ path: plan.path, mode: plan.mine.mode, content: outcome.text });
          continue;
        }
        items.push({ kind: 'text', path: plan.path, blocks: outcome.blocks });
      } else {
        items.push({
          kind: 'whole',
          path: plan.path,
          mine: plan.mine ? 'changed' : 'removed',
          theirs: plan.theirs ? 'changed' : 'removed',
        });
      }
      pending.push({ mine: plan.mine, theirs: plan.theirs });
    }

    const write = async (extra: FileWrite[]): Promise<CombineOutcome> => {
      try {
        await commitCombination(github, repo, {
          target,
          targetHead,
          sourceHead,
          writes: [...writes, ...extra],
          message,
        });
      } catch (error) {
        throw new CombineError(error instanceof DraftMovedError ? 'moved' : 'failed', error);
      }
      await refresh(target);
      track('drafts_combined', { by: 'glosa', choices: items.length });
      return { kind: 'done' };
    };

    if (items.length === 0) return write([]);

    return {
      kind: 'choices',
      items,
      finish: (resolutions) =>
        write(
          items.flatMap((item, i): FileWrite[] => {
            const sides = pending[i];
            const decided = resolutions[i] ?? [];
            if (!sides) return [];
            if (item.kind === 'text') {
              return [
                {
                  path: item.path,
                  mode: sides.mine?.mode ?? '100644',
                  content: resolveDocument(item.blocks, decided),
                },
              ];
            }
            // Whole files: keeping mine needs no change.
            if (decided[0] !== 'theirs') return [];
            return [
              {
                path: item.path,
                mode: sides.theirs?.mode ?? sides.mine?.mode ?? '100644',
                sha: sides.theirs?.sha ?? null,
              },
            ];
          }),
        ),
    };
  };

  return run;
}
