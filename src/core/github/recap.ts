import { toHistoryEntry } from './activity.ts';
import type { GitHubClient } from './client.ts';
import type { ChangedFile } from './drafts.ts';
import type { HistoryEntry, RepoRef } from './types.ts';

/**
 * Everything that changed in a space during a stretch of time: versions, publish proposals and
 * the changes to its files, in the published version and in the drafts.
 */

export interface RecapVersion extends HistoryEntry {
  /** V1, V2… */
  id: string;
  /** The draft it was saved in; null for the published version. */
  draft: string | null;
}

export interface RecapProposal {
  /** P and its number on GitHub. */
  id: string;
  number: number;
  title: string;
  body: string;
  state: 'open' | 'published' | 'closed without publishing';
  author: string | null;
  createdAt: string;
  draft: string;
  url: string;
}

export interface RecapDiff {
  path: string;
  change: ChangedFile['change'];
  additions: number;
  deletions: number;
  /** Null for images and other files without lines, and for changes too large for GitHub. */
  patch: string | null;
  draft: string | null;
}

export interface RecapChanges {
  versions: RecapVersion[];
  /** Versions that exist but were not read. */
  moreVersions: number;
  proposals: RecapProposal[];
  diffs: RecapDiff[];
  /** Drafts that changed but were not read. */
  moreDrafts: number;
}

/** Each draft costs a request, so only the most recently changed are read. */
const MAX_DRAFTS = 8;
/** 100 per page. A week with more activity than this is summarized from the newest. */
const MAX_ACTIVITY_PAGES = 5;
const MAX_VERSIONS = 150;

const NO_VERSION = /^0+$/;

const statusOf = (error: unknown): unknown =>
  typeof error === 'object' && error !== null && 'status' in error ? error.status : null;

/** How one draft moved: from the version before the range to the latest one. */
export interface Movement {
  branch: string;
  /** Null when the draft was created during the range. */
  before: string | null;
  byBot: boolean;
}

interface ActivityLike {
  ref: string;
  before: string;
  after: string;
  timestamp: string;
  actor?: { login?: string } | null;
}

/** Drafts that moved since `from`, newest first. `activity` comes newest first, as on GitHub. */
export function movements(activity: readonly ActivityLike[], from: number): Movement[] {
  const found = new Map<string, Movement | null>();
  for (const a of activity) {
    if (!a.ref.startsWith('refs/heads/') || Date.parse(a.timestamp) < from) continue;
    const branch = a.ref.slice('refs/heads/'.length);
    const seen = found.get(branch);
    if (seen === null) continue;
    if (seen === undefined) {
      const deleted = NO_VERSION.test(a.after);
      found.set(
        branch,
        deleted
          ? null
          : {
              branch,
              before: NO_VERSION.test(a.before) ? null : a.before,
              byBot: a.actor?.login?.endsWith('[bot]') ?? false,
            },
      );
    } else if (seen.before !== null) {
      // An older step of the same draft: the range starts further back.
      seen.before = NO_VERSION.test(a.before) ? null : a.before;
    }
  }
  return [...found.values()].filter((m) => m !== null);
}

async function listActivity(gh: GitHubClient, ref: RepoRef, from: number): Promise<ActivityLike[]> {
  const all: ActivityLike[] = [];
  let pages = 0;
  const iterator = gh.paginate.iterator('GET /repos/{owner}/{repo}/activity', {
    ...ref,
    time_period: 'week',
    per_page: 100,
  });
  for await (const { data } of iterator) {
    all.push(...data);
    pages += 1;
    const oldest = data.at(-1);
    if (!oldest || Date.parse(oldest.timestamp) < from || pages >= MAX_ACTIVITY_PAGES) break;
  }
  return all;
}

async function compare(gh: GitHubClient, ref: RepoRef, base: string, head: string) {
  const { data } = await gh.request('GET /repos/{owner}/{repo}/compare/{basehead}', {
    ...ref,
    basehead: `${base}...${head}`,
    per_page: 100,
  });
  // Versions come oldest first; with more than a page, the newest are on the last one.
  let commits = data.commits;
  if (data.total_commits > 100) {
    const last = await gh.request('GET /repos/{owner}/{repo}/compare/{basehead}', {
      ...ref,
      basehead: `${base}...${head}`,
      per_page: 100,
      page: Math.ceil(data.total_commits / 100),
    });
    commits = [...commits, ...last.data.commits];
  }
  return {
    commits: commits.map((c) => ({
      entry: toHistoryEntry(c),
      savedAt: Date.parse(c.commit.committer?.date ?? c.commit.author?.date ?? ''),
    })),
    total: data.total_commits,
    files: (data.files ?? []).map((f): Omit<RecapDiff, 'draft'> => ({
      path: f.filename,
      change:
        f.status === 'added' || f.status === 'removed' || f.status === 'renamed'
          ? f.status
          : 'modified',
      additions: f.additions,
      deletions: f.deletions,
      patch: f.patch ?? null,
    })),
  };
}

interface BranchChanges {
  entries: HistoryEntry[];
  more: number;
  files: Omit<RecapDiff, 'draft'>[];
}

/** The published version by dates, when GitHub can't tell which version the range started at. */
async function publishedByDate(
  gh: GitHubClient,
  ref: RepoRef,
  branch: string,
  from: number,
): Promise<BranchChanges> {
  let data;
  try {
    ({ data } = await gh.request('GET /repos/{owner}/{repo}/commits', {
      ...ref,
      sha: branch,
      since: new Date(from).toISOString(),
      per_page: 100,
    }));
  } catch (error) {
    // A space without versions yet.
    if (statusOf(error) === 409) return { entries: [], more: 0, files: [] };
    throw error;
  }
  const oldest = data.at(-1);
  if (!oldest) return { entries: [], more: 0, files: [] };
  const base = oldest.parents[0]?.sha ?? oldest.sha;
  const files = base === data[0]?.sha ? [] : (await compare(gh, ref, base, branch)).files;
  return { entries: data.map(toHistoryEntry), more: 0, files };
}

async function publishedChanges(
  gh: GitHubClient,
  ref: RepoRef,
  branch: string,
  before: string | null,
  from: number,
): Promise<BranchChanges> {
  if (before === null) return publishedByDate(gh, ref, branch, from);
  try {
    const { commits, total, files } = await compare(gh, ref, before, branch);
    return {
      entries: commits.map((c) => c.entry).reverse(),
      more: total - commits.length,
      files,
    };
  } catch (error) {
    // The version it started from is gone (rewritten history).
    if (statusOf(error) === 404) return publishedByDate(gh, ref, branch, from);
    throw error;
  }
}

/** What a draft has that the published version lacks, if any of it was saved in the range. */
async function draftChanges(
  gh: GitHubClient,
  ref: RepoRef,
  defaultBranch: string,
  movement: Movement,
  from: number,
): Promise<BranchChanges | null> {
  try {
    const { commits, total, files } = await compare(gh, ref, defaultBranch, movement.branch);
    const entries = commits
      .filter((c) => movement.before === null || c.savedAt >= from)
      .map((c) => c.entry)
      .reverse();
    return entries.length === 0 ? null : { entries, more: total - commits.length, files };
  } catch (error) {
    // Deleted meanwhile, or sharing nothing with the published version.
    if (statusOf(error) === 404) return null;
    throw error;
  }
}

async function listProposals(
  gh: GitHubClient,
  ref: RepoRef,
  from: number,
): Promise<RecapProposal[]> {
  const { data } = await gh.request('GET /repos/{owner}/{repo}/pulls', {
    ...ref,
    state: 'all',
    sort: 'updated',
    direction: 'desc',
    per_page: 50,
  });
  return data
    .filter((p) => Date.parse(p.updated_at) >= from)
    .map((p) => ({
      id: `P${String(p.number)}`,
      number: p.number,
      title: p.title,
      body: (p.body ?? '').trim(),
      state: p.merged_at ? 'published' : p.state === 'open' ? 'open' : 'closed without publishing',
      author: p.user?.login ?? null,
      createdAt: p.created_at,
      draft: p.head.ref,
      url: p.html_url,
    }));
}

/** Reads what changed in the space since `from` (epoch ms, at most a week ago). */
export async function collectChanges(
  gh: GitHubClient,
  ref: RepoRef,
  defaultBranch: string,
  from: number,
): Promise<RecapChanges> {
  const [activity, proposals] = await Promise.all([
    listActivity(gh, ref, from),
    listProposals(gh, ref, from),
  ]);
  const moved = movements(activity, from);
  const published = moved.find((m) => m.branch === defaultBranch);
  // People's drafts before the ones bots keep updating.
  const drafts = moved
    .filter((m) => m.branch !== defaultBranch)
    .sort((a, b) => Number(a.byBot) - Number(b.byBot));
  const [main, ...others] = await Promise.all([
    publishedChanges(gh, ref, defaultBranch, published?.before ?? null, from),
    ...drafts.slice(0, MAX_DRAFTS).map(async (m) => ({
      draft: m.branch,
      changes: await draftChanges(gh, ref, defaultBranch, m, from),
    })),
  ]);

  const seen = new Set<string>();
  const versions: Omit<RecapVersion, 'id'>[] = [];
  const diffs: RecapDiff[] = [];
  let more = 0;
  const add = (draft: string | null, changes: BranchChanges) => {
    for (const entry of changes.entries) {
      if (seen.has(entry.sha)) continue;
      seen.add(entry.sha);
      versions.push({ ...entry, draft });
    }
    diffs.push(...changes.files.map((f) => ({ ...f, draft })));
    more += changes.more;
  };
  add(null, main);
  for (const { draft, changes } of others) if (changes) add(draft, changes);

  return {
    versions: versions
      .sort((a, b) => Date.parse(b.date) - Date.parse(a.date))
      .slice(0, MAX_VERSIONS)
      .map((v, i) => ({ ...v, id: `V${String(i + 1)}` })),
    moreVersions: more + Math.max(0, versions.length - MAX_VERSIONS),
    proposals,
    diffs,
    moreDrafts: Math.max(0, drafts.length - MAX_DRAFTS),
  };
}
