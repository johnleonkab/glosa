import { describe, expect, it } from 'vitest';
import type { CommentReply, CommentThread } from './github.ts';
import { mergeReplies, mergeThreads } from './recent.ts';

const thread = (number: number, updatedAt: string, resolved = false): CommentThread => ({
  number,
  meta: { v: 1, path: 'a.md', commit: null, quote: null },
  text: `t${number}`,
  author: { login: 'ana', avatarUrl: null },
  resolved,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt,
  replyCount: 0,
  url: '',
});

const reply = (id: number, createdAt: string): CommentReply => ({
  id,
  text: `r${id}`,
  author: { login: 'ana', avatarUrl: null },
  createdAt,
  url: '',
});

describe('mergeThreads', () => {
  it('adds a thread the list does not have yet', () => {
    const { threads, ahead } = mergeThreads([thread(1, 'a')], [thread(2, 'b')]);
    expect(threads.map((t) => t.number)).toEqual([1, 2]);
    expect(ahead).toHaveLength(1);
  });

  it('prefers a newer local copy, e.g. just resolved', () => {
    const { threads } = mergeThreads(
      [thread(1, '2026-01-01T00:00:00Z')],
      [thread(1, '2026-01-01T00:01:00Z', true)],
    );
    expect(threads[0]?.resolved).toBe(true);
  });

  it('forgets local copies once the list catches up', () => {
    const { threads, ahead } = mergeThreads(
      [thread(1, '2026-01-01T00:02:00Z')],
      [thread(1, '2026-01-01T00:01:00Z', true)],
    );
    expect(threads[0]?.resolved).toBe(false);
    expect(ahead).toEqual([]);
  });
});

describe('mergeReplies', () => {
  it('adds missing replies in order and drops those the list has', () => {
    const { replies, ahead } = mergeReplies(
      [reply(1, '2026-01-01T00:00:00Z')],
      [reply(1, '2026-01-01T00:00:00Z'), reply(2, '2026-01-01T00:01:00Z')],
    );
    expect(replies.map((r) => r.id)).toEqual([1, 2]);
    expect(ahead.map((r) => r.id)).toEqual([2]);
  });
});
