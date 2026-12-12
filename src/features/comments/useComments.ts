import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { usePlatform } from '../../app/platform-context';
import type { TextAnchor } from '../../core/comments/anchor.ts';
import { buildIssueTitle, type ThreadMeta } from '../../core/comments/format.ts';
import {
  CommentsUnavailableError,
  createThread,
  listMentionable,
  listReplies,
  listThreads,
  replyToThread,
  setThreadResolved,
} from '../../core/comments/github.ts';
import type { PendingComment } from '../../core/comments/pending.ts';
import type { RepoRef } from '../../core/github/types.ts';

/** New comments from others show up within this time while a document is open. */
const POLL_MS = 60_000;

export const commentKeys = {
  threads: (r: RepoRef) => ['threads', r.owner, r.repo] as const,
  replies: (r: RepoRef, n: number) => ['replies', r.owner, r.repo, n] as const,
  mentionable: (r: RepoRef) => ['mentionable', r.owner, r.repo] as const,
  pending: (r: RepoRef, branch: string, path: string) =>
    ['pending-comments', r.owner, r.repo, branch, path] as const,
};

const noRetryWhenUnavailable = (count: number, error: unknown) =>
  !(error instanceof CommentsUnavailableError) && count < 2;

/** All comment threads of the repository; callers filter by document. */
export function useThreads(repo: RepoRef) {
  const { github } = usePlatform();
  return useQuery({
    queryKey: commentKeys.threads(repo),
    queryFn: () => listThreads(github, repo),
    staleTime: 20_000,
    // Requests revalidate with ETags, so unchanged polls are cheap 304s.
    refetchInterval: POLL_MS,
    refetchOnWindowFocus: true,
    retry: noRetryWhenUnavailable,
  });
}

export function useReplies(repo: RepoRef, number: number | null) {
  const { github } = usePlatform();
  return useQuery({
    queryKey: commentKeys.replies(repo, number ?? 0),
    queryFn: () => listReplies(github, repo, number ?? 0),
    enabled: number !== null,
    refetchInterval: POLL_MS,
    retry: noRetryWhenUnavailable,
  });
}

export function useMentionable(repo: RepoRef, enabled: boolean) {
  const { github } = usePlatform();
  return useQuery({
    queryKey: commentKeys.mentionable(repo),
    queryFn: () => listMentionable(github, repo),
    enabled,
    staleTime: 10 * 60_000,
    retry: noRetryWhenUnavailable,
  });
}

export function usePendingComments(repo: RepoRef, branch: string, path: string) {
  const { pendingComments } = usePlatform();
  return useQuery({
    queryKey: commentKeys.pending(repo, branch, path),
    queryFn: () => pendingComments.list({ ...repo, branch, path }),
    staleTime: Infinity,
  });
}

/** Everything that changes comments on one document. */
export function useCommentActions(repo: RepoRef, branch: string, path: string) {
  const { github, pendingComments } = usePlatform();
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const { owner, repo: name } = repo;

  return useMemo(() => {
    const ref = { owner, repo: name };
    const loc = { ...ref, branch, path };
    const refreshThreads = () =>
      queryClient.invalidateQueries({ queryKey: commentKeys.threads(ref) });
    const refreshPending = () =>
      queryClient.invalidateQueries({ queryKey: commentKeys.pending(ref, branch, path) });
    const link = () => ({
      label: t('comments.openInGlosa'),
      url: `${window.location.origin}/${owner}/${name}/${path.split('/').map(encodeURIComponent).join('/')}`,
    });

    const publish = async (text: string, quote: TextAnchor | null, commit: string | null) => {
      const meta: ThreadMeta = { v: 1, path, commit, quote };
      return createThread(github, ref, {
        meta,
        text,
        title: buildIssueTitle(t('comments.issueTitle'), meta),
        link: link(),
      });
    };

    return {
      /** Publishes a comment now (its text exists in the saved version). */
      async create(text: string, quote: TextAnchor | null) {
        const number = await publish(text, quote, null);
        await refreshThreads();
        return number;
      },

      /** Keeps a comment on unsaved text on this device until the version is saved. */
      async addPending(text: string, quote: TextAnchor) {
        const comment: PendingComment = {
          id: crypto.randomUUID(),
          text,
          quote,
          createdAt: Date.now(),
        };
        await pendingComments.add(loc, comment);
        await refreshPending();
        return comment.id;
      },

      async removePending(id: string) {
        await pendingComments.remove(loc, id);
        await refreshPending();
      },

      /** Discarding unsaved changes discards the comments made on them. */
      async discardPending() {
        await pendingComments.clear(loc);
        await refreshPending();
      },

      /** After a version is saved: its pending comments become real threads. */
      async publishPending(commit: string): Promise<{ failed: number }> {
        const pending = await pendingComments.list(loc);
        let failed = 0;
        for (const comment of pending) {
          try {
            await publish(comment.text, comment.quote, commit);
            await pendingComments.remove(loc, comment.id);
          } catch {
            failed++;
          }
        }
        if (pending.length > 0) await Promise.all([refreshThreads(), refreshPending()]);
        return { failed };
      },

      async reply(number: number, text: string) {
        await replyToThread(github, ref, number, text);
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: commentKeys.replies(ref, number) }),
          refreshThreads(),
        ]);
      },

      async setResolved(number: number, resolved: boolean) {
        await setThreadResolved(github, ref, number, resolved);
        await refreshThreads();
      },
    };
  }, [github, pendingComments, queryClient, t, owner, name, branch, path]);
}

export type CommentActions = ReturnType<typeof useCommentActions>;
