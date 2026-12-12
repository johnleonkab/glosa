import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { usePlatform } from '../../app/platform-context';
import type { TextAnchor } from '../../core/comments/anchor.ts';
import { buildIssueTitle, type ThreadMeta } from '../../core/comments/format.ts';
import {
  CommentsUnavailableError,
  type CommentReply,
  type CommentThread,
  createThread,
  listMentionable,
  listReplies,
  listThreads,
  replyToThread,
  setThreadResolved,
} from '../../core/comments/github.ts';
import type { PendingComment } from '../../core/comments/pending.ts';
import { detectClaude } from '../../core/github/claude.ts';
import type { RepoRef } from '../../core/github/types.ts';
import { mergeReplies, mergeThreads } from '../../core/comments/recent.ts';

/** New comments from others show up within this time while a document is open. */
const POLL_MS = 60_000;

export const commentKeys = {
  threads: (r: RepoRef) => ['threads', r.owner, r.repo] as const,
  replies: (r: RepoRef, n: number) => ['replies', r.owner, r.repo, n] as const,
  mentionable: (r: RepoRef) => ['mentionable', r.owner, r.repo] as const,
  claude: (r: RepoRef) => ['claude', r.owner, r.repo] as const,
  pending: (r: RepoRef, branch: string, path: string) =>
    ['pending-comments', r.owner, r.repo, branch, path] as const,
};

/**
 * What this device just wrote, kept until GitHub's lists include it (they lag a few seconds).
 * Without this, a refetch right after commenting could hide the new comment until a reload.
 */
const writtenThreads = new Map<string, CommentThread[]>();
const writtenReplies = new Map<string, CommentReply[]>();
const repoKey = (r: RepoRef) => `${r.owner}/${r.repo}`;
const replyKey = (r: RepoRef, n: number) => `${r.owner}/${r.repo}#${n}`;

function rememberThread(r: RepoRef, thread: CommentThread) {
  const others = (writtenThreads.get(repoKey(r)) ?? []).filter((t) => t.number !== thread.number);
  writtenThreads.set(repoKey(r), [...others, thread]);
}

const noRetryWhenUnavailable = (count: number, error: unknown) =>
  !(error instanceof CommentsUnavailableError) && count < 2;

/** All comment threads of the repository; callers filter by document. */
export function useThreads(repo: RepoRef) {
  const { github } = usePlatform();
  return useQuery({
    queryKey: commentKeys.threads(repo),
    queryFn: async () => {
      const { threads, ahead } = mergeThreads(
        await listThreads(github, repo),
        writtenThreads.get(repoKey(repo)) ?? [],
      );
      writtenThreads.set(repoKey(repo), ahead);
      return threads;
    },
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
    queryFn: async () => {
      const n = number ?? 0;
      const { replies, ahead } = mergeReplies(
        await listReplies(github, repo, n),
        writtenReplies.get(replyKey(repo, n)) ?? [],
      );
      writtenReplies.set(replyKey(repo, n), ahead);
      return replies;
    },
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

/** Whether Claude is set up to answer in this space's conversations (null when it isn't). */
export function useClaudeSetup(repo: RepoRef, enabled: boolean) {
  const { github } = usePlatform();
  return useQuery({
    queryKey: commentKeys.claude(repo),
    queryFn: () => detectClaude(github, repo),
    enabled,
    staleTime: 5 * 60_000,
    retry: false,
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
    /** Shows a thread as GitHub returned it, before the (lagging) list includes it. */
    const showThread = (thread: CommentThread) => {
      rememberThread(ref, thread);
      queryClient.setQueryData<CommentThread[]>(commentKeys.threads(ref), (old) => [
        ...(old ?? []).filter((t) => t.number !== thread.number),
        thread,
      ]);
    };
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
        const thread = await publish(text, quote, null);
        showThread(thread);
        return thread.number;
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
            showThread(await publish(comment.text, comment.quote, commit));
            await pendingComments.remove(loc, comment.id);
          } catch {
            failed++;
          }
        }
        if (pending.length > 0) await refreshPending();
        return { failed };
      },

      async reply(number: number, text: string) {
        const reply = await replyToThread(github, ref, number, text);
        const key = replyKey(ref, number);
        writtenReplies.set(key, [...(writtenReplies.get(key) ?? []), reply]);
        queryClient.setQueryData<CommentReply[]>(commentKeys.replies(ref, number), (old) => [
          ...(old ?? []).filter((r) => r.id !== reply.id),
          reply,
        ]);
        queryClient.setQueryData<CommentThread[]>(commentKeys.threads(ref), (old) =>
          old?.map((t) => (t.number === number ? { ...t, replyCount: t.replyCount + 1 } : t)),
        );
      },

      async setResolved(number: number, resolved: boolean) {
        const thread = await setThreadResolved(github, ref, number, resolved);
        if (thread) showThread(thread);
        else await refreshThreads();
      },
    };
  }, [github, pendingComments, queryClient, t, owner, name, branch, path]);
}

export type CommentActions = ReturnType<typeof useCommentActions>;
