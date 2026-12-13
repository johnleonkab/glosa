import type { GitHubClient } from './client.ts';
import type { BlobMode, RepoRef } from './types.ts';

/**
 * Drafts (Git branches) and moving changes between them, with the GitHub API only.
 * Glosa names the drafts it creates `glosa/<login>/<name>`; Claude's are `claude/…`.
 */

export interface Draft {
  name: string;
  /** Latest version (commit SHA). */
  head: string;
  /** Changes reach it only through a publish proposal (GitHub branch protection). */
  protected: boolean;
}

export type DraftOwner =
  | { kind: 'claude'; issue: number | null }
  | { kind: 'person'; login: string; title: string }
  | { kind: 'unknown' };

const status = (error: unknown): unknown =>
  typeof error === 'object' && error !== null && 'status' in error ? error.status : null;

export async function listDrafts(gh: GitHubClient, ref: RepoRef): Promise<Draft[]> {
  const branches = await gh.paginate('GET /repos/{owner}/{repo}/branches', {
    ...ref,
    per_page: 100,
  });
  return branches.map((b) => ({ name: b.name, head: b.commit.sha, protected: b.protected }));
}

/** Who a draft belongs to, from its name. */
export function draftOwner(name: string): DraftOwner {
  const claude = /^claude\/(?:issue-(\d+))?/.exec(name);
  if (claude) return { kind: 'claude', issue: claude[1] ? Number(claude[1]) : null };
  const glosa = /^glosa\/([^/]+)\/(.+)$/.exec(name);
  if (glosa?.[1] && glosa[2]) {
    return { kind: 'person', login: glosa[1], title: glosa[2].replace(/-/g, ' ') };
  }
  return { kind: 'unknown' };
}

/** A branch name for a new draft, unique among the existing ones. */
export function newDraftName(login: string, title: string, existing: Iterable<string>): string {
  const slug =
    title
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48)
      .replace(/-+$/, '') || 'draft';
  const taken = new Set(existing);
  const stem = `glosa/${login}/${slug}`;
  if (!taken.has(stem)) return stem;
  for (let n = 2; ; n++) if (!taken.has(`${stem}-${n}`)) return `${stem}-${n}`;
}

export async function createDraft(
  gh: GitHubClient,
  ref: RepoRef,
  params: { name: string; from: string },
): Promise<void> {
  await gh.request('POST /repos/{owner}/{repo}/git/refs', {
    ...ref,
    ref: `refs/heads/${params.name}`,
    sha: params.from,
  });
}

export async function deleteDraft(gh: GitHubClient, ref: RepoRef, name: string): Promise<void> {
  await gh.request('DELETE /repos/{owner}/{repo}/git/refs/{ref}', {
    ...ref,
    ref: `heads/${name}`,
  });
}

export interface ChangedFile {
  path: string;
  change: 'added' | 'removed' | 'modified' | 'renamed';
  previousPath: string | null;
}

/** What `head` has that `base` does not, and the other way round. */
export interface Comparison {
  /** The last version both share. */
  mergeBase: string;
  /** Versions in head that base does not have. */
  ahead: number;
  /** Versions in base that head does not have. */
  behind: number;
  files: ChangedFile[];
  /** Who saved head's latest version, and when. */
  lastAuthor: { name: string; login: string | null; avatarUrl: string | null } | null;
  lastDate: string | null;
}

export async function compareDrafts(
  gh: GitHubClient,
  ref: RepoRef,
  base: string,
  head: string,
): Promise<Comparison> {
  const { data } = await gh.request('GET /repos/{owner}/{repo}/compare/{basehead}', {
    ...ref,
    basehead: `${base}...${head}`,
    per_page: 100,
  });
  const latest = data.commits.at(-1);
  return {
    mergeBase: data.merge_base_commit.sha,
    ahead: data.ahead_by,
    behind: data.behind_by,
    files: (data.files ?? []).map((f) => ({
      path: f.filename,
      change:
        f.status === 'added' || f.status === 'removed' || f.status === 'renamed'
          ? f.status
          : 'modified',
      previousPath: f.previous_filename ?? null,
    })),
    lastAuthor: latest
      ? {
          name: latest.commit.author?.name ?? latest.author?.login ?? '',
          login: latest.author?.login ?? null,
          avatarUrl: latest.author?.avatar_url ?? null,
        }
      : null,
    lastDate: latest?.commit.author?.date ?? latest?.commit.committer?.date ?? null,
  };
}

export type MergeResult = 'merged' | 'nothing' | 'conflict';

/** Brings `source` into `target` on GitHub's side. 'conflict' when Git can't combine them alone. */
export async function mergeDrafts(
  gh: GitHubClient,
  ref: RepoRef,
  params: { target: string; source: string; message: string },
): Promise<MergeResult> {
  try {
    const response = await gh.request('POST /repos/{owner}/{repo}/merges', {
      ...ref,
      base: params.target,
      head: params.source,
      commit_message: params.message,
    });
    return (response.status as number) === 204 ? 'nothing' : 'merged';
  } catch (error) {
    if (status(error) === 409) return 'conflict';
    throw error;
  }
}

export interface FileEntry {
  sha: string;
  mode: BlobMode;
}

/** Every file in a version, by path. Versions never change, so this can be cached forever. */
export async function getFiles(
  gh: GitHubClient,
  ref: RepoRef,
  commitSha: string,
): Promise<{ files: Map<string, FileEntry>; truncated: boolean }> {
  const { data } = await gh.request('GET /repos/{owner}/{repo}/git/trees/{tree_sha}', {
    ...ref,
    tree_sha: commitSha,
    recursive: 'true',
  });
  const files = new Map<string, FileEntry>();
  for (const e of data.tree) {
    if (e.type === 'blob' && e.path && e.sha) {
      files.set(e.path, { sha: e.sha, mode: e.mode as BlobMode });
    }
  }
  return { files, truncated: data.truncated };
}

/** One file's fate when combining two drafts. */
export type FilePlan =
  /** Only the other draft changed it: take its version (null removes the file). */
  | { kind: 'take'; path: string; entry: FileEntry | null }
  /** Both changed it, differently. */
  | {
      kind: 'both';
      path: string;
      base: FileEntry | null;
      mine: FileEntry | null;
      theirs: FileEntry | null;
    };

const sameEntry = (a: FileEntry | undefined, b: FileEntry | undefined) =>
  a?.sha === b?.sha && a?.mode === b?.mode;

/**
 * Compares three versions file by file: the last shared one (base), the draft receiving the
 * changes (mine) and the draft they come from (theirs). Files only one side changed need no
 * decision; files both changed are merged or chosen.
 */
export function planCombine(
  base: Map<string, FileEntry>,
  mine: Map<string, FileEntry>,
  theirs: Map<string, FileEntry>,
): FilePlan[] {
  const paths = new Set([...base.keys(), ...mine.keys(), ...theirs.keys()]);
  const plan: FilePlan[] = [];
  for (const path of [...paths].sort()) {
    const b = base.get(path);
    const m = mine.get(path);
    const t = theirs.get(path);
    if (sameEntry(t, b) || sameEntry(m, t)) continue;
    if (sameEntry(m, b)) {
      plan.push({ kind: 'take', path, entry: t ?? null });
    } else {
      plan.push({ kind: 'both', path, base: b ?? null, mine: m ?? null, theirs: t ?? null });
    }
  }
  return plan;
}

export type FileWrite =
  | { path: string; mode: BlobMode; sha: string | null }
  | { path: string; mode: BlobMode; content: string };

/** The draft moved on while combining (someone saved): nothing was written, start again. */
export class DraftMovedError extends Error {
  constructor() {
    super('The draft has a newer version.');
    this.name = 'DraftMovedError';
  }
}

/**
 * Writes files as one version on top of `parents[0]` (the draft's latest version as read).
 * Never forces: if the draft moved since then, nothing changes and DraftMovedError is thrown.
 */
async function writeVersion(
  gh: GitHubClient,
  ref: RepoRef,
  params: { branch: string; parents: string[]; writes: FileWrite[]; message: string },
): Promise<string> {
  const head = params.parents[0];
  if (!head) throw new Error('A version needs a parent.');
  const { data: parent } = await gh.request('GET /repos/{owner}/{repo}/git/commits/{commit_sha}', {
    ...ref,
    commit_sha: head,
  });
  let treeSha = parent.tree.sha;
  if (params.writes.length > 0) {
    const { data: tree } = await gh.request('POST /repos/{owner}/{repo}/git/trees', {
      ...ref,
      base_tree: parent.tree.sha,
      tree: params.writes.map((w) =>
        'content' in w
          ? { path: w.path, mode: w.mode, type: 'blob' as const, content: w.content }
          : { path: w.path, mode: w.mode, type: 'blob' as const, sha: w.sha },
      ),
    });
    treeSha = tree.sha;
  }
  const { data: commit } = await gh.request('POST /repos/{owner}/{repo}/git/commits', {
    ...ref,
    message: params.message,
    tree: treeSha,
    parents: params.parents,
  });
  try {
    await gh.request('PATCH /repos/{owner}/{repo}/git/refs/{ref}', {
      ...ref,
      ref: `heads/${params.branch}`,
      sha: commit.sha,
      force: false,
    });
  } catch (error) {
    if (status(error) === 422) throw new DraftMovedError();
    throw error;
  }
  return commit.sha;
}

/**
 * Writes the combination of two drafts as one version with both as parents, so GitHub knows the
 * other draft is now included. Never forces: if `target` moved since `targetHead`, nothing changes.
 */
export function commitCombination(
  gh: GitHubClient,
  ref: RepoRef,
  params: {
    target: string;
    targetHead: string;
    sourceHead: string;
    writes: FileWrite[];
    message: string;
  },
): Promise<string> {
  return writeVersion(gh, ref, {
    branch: params.target,
    parents: [params.targetHead, params.sourceHead],
    writes: params.writes,
    message: params.message,
  });
}

/** Saves several files as one version on top of `head`. Never forces (DraftMovedError). */
export function commitFiles(
  gh: GitHubClient,
  ref: RepoRef,
  params: { branch: string; head: string; writes: FileWrite[]; message: string },
): Promise<string> {
  return writeVersion(gh, ref, {
    branch: params.branch,
    parents: [params.head],
    writes: params.writes,
    message: params.message,
  });
}

/** Opens a publish proposal (pull request), or finds the one already open. Returns its page. */
export async function openProposal(
  gh: GitHubClient,
  ref: RepoRef,
  params: { base: string; head: string; title: string; body: string },
): Promise<string> {
  const { data: existing } = await gh.request('GET /repos/{owner}/{repo}/pulls', {
    ...ref,
    head: `${ref.owner}:${params.head}`,
    base: params.base,
    state: 'open',
  });
  const open = existing[0];
  if (open) return open.html_url;
  const { data } = await gh.request('POST /repos/{owner}/{repo}/pulls', {
    ...ref,
    base: params.base,
    head: params.head,
    title: params.title,
    body: params.body,
  });
  return data.html_url;
}

/**
 * The draft a comment points to, from a link to it on github.com (Claude ends its replies with
 * "View branch" or "Create PR" links). Null when there is none.
 */
export function linkedDraft(text: string, ref: RepoRef): string | null {
  const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const repo = `github\\.com/${escape(ref.owner)}/${escape(ref.repo)}`;
  const tree = new RegExp(`${repo}/tree/([^\\s)\\]"'<>?#]+)`, 'i').exec(text);
  const compare = new RegExp(
    `${repo}/compare/[^\\s)\\]"'<>?#]+?\\.\\.\\.([^\\s)\\]"'<>?#]+)`,
    'i',
  ).exec(text);
  const raw = tree?.[1] ?? compare?.[1];
  if (!raw) return null;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}
