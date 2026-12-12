import type { CommentReply, CommentThread } from './github.ts';

/**
 * GitHub's issue lists lag a few seconds behind writes, so a list fetched right after creating,
 * resolving or replying can miss the change. These keep what this device just wrote on top of
 * what the list returns, until the list catches up.
 */

/** Threads from the list, with newer copies written on this device taking their place. */
export function mergeThreads(
  listed: CommentThread[],
  written: CommentThread[],
): { threads: CommentThread[]; ahead: CommentThread[] } {
  const ahead = written.filter((w) => {
    const l = listed.find((t) => t.number === w.number);
    return !l || l.updatedAt < w.updatedAt;
  });
  const byNumber = new Map(ahead.map((t) => [t.number, t]));
  const threads = listed.map((t) => byNumber.get(t.number) ?? t);
  const missing = ahead.filter((w) => !listed.some((t) => t.number === w.number));
  return { threads: [...threads, ...missing], ahead };
}

/** Replies from the list, plus replies written on this device that it doesn't have yet. */
export function mergeReplies(
  listed: CommentReply[],
  written: CommentReply[],
): { replies: CommentReply[]; ahead: CommentReply[] } {
  const ahead = written.filter((w) => !listed.some((r) => r.id === w.id));
  const replies = [...listed, ...ahead].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return { replies, ahead };
}
