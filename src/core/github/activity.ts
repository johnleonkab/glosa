import type { GitHubClient } from './client.ts';
import type { Draft } from './drafts.ts';
import type { HistoryEntry, RepoRef } from './types.ts';

/** How the drafts moved between two looks at the list. */
export interface HeadChanges {
  /** Drafts with new versions: from the last version seen to the current one. */
  changed: { name: string; from: string; to: string }[];
  created: { name: string; to: string }[];
  deleted: string[];
}

/** Compares the versions seen last time (name → latest version) with the drafts now. */
export function diffHeads(seen: ReadonlyMap<string, string>, now: readonly Draft[]): HeadChanges {
  const changes: HeadChanges = { changed: [], created: [], deleted: [] };
  const names = new Set<string>();
  for (const draft of now) {
    names.add(draft.name);
    const before = seen.get(draft.name);
    if (before === undefined) changes.created.push({ name: draft.name, to: draft.head });
    else if (before !== draft.head)
      changes.changed.push({ name: draft.name, from: before, to: draft.head });
  }
  for (const name of seen.keys()) if (!names.has(name)) changes.deleted.push(name);
  return changes;
}

/** A commit as GitHub's lists and comparisons describe it. */
interface CommitLike {
  sha: string;
  html_url: string;
  commit: {
    message: string;
    author: { name?: string; date?: string } | null;
    committer: { date?: string } | null;
  };
  author: { login?: string; avatar_url?: string } | null;
}

export function toHistoryEntry(c: CommitLike): HistoryEntry {
  const [title = '', ...rest] = c.commit.message.split('\n');
  return {
    sha: c.sha,
    title,
    body: rest.join('\n').trim(),
    authorName: c.commit.author?.name ?? c.author?.login ?? '',
    authorLogin: c.author?.login ?? null,
    avatarUrl: c.author?.avatar_url ?? null,
    date: c.commit.author?.date ?? c.commit.committer?.date ?? '',
    url: c.html_url,
  };
}

/**
 * The versions `head` has that `base` doesn't, newest first (at most `limit`). Throws when GitHub
 * can't compare them (e.g. the draft was rewritten and `base` no longer exists).
 */
export async function versionsBetween(
  gh: GitHubClient,
  ref: RepoRef,
  base: string,
  head: string,
  limit = 20,
): Promise<{ entries: HistoryEntry[]; total: number }> {
  const { data } = await gh.request('GET /repos/{owner}/{repo}/compare/{basehead}', {
    ...ref,
    basehead: `${base}...${head}`,
    per_page: limit,
  });
  const entries = data.commits.slice(-limit).reverse().map(toHistoryEntry);
  return { entries, total: data.ahead_by };
}
