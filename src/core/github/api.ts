import { base64ToBytes, bytesToBase64, decodeUtf8, encodeUtf8Base64 } from '../encoding.ts';
import { fileKind } from '../files.ts';
import { joinPath } from '../paths.ts';
import type { GitHubClient } from './client.ts';
import { buildTree, type FlatEntry, type MoveEntry } from './tree.ts';
import type {
  FileContent,
  HistoryPage,
  RepoRef,
  RepoSummary,
  RepoTree,
  SavedVersion,
} from './types.ts';

/** Images above this size are not previewed inline. */
const MAX_INLINE_BINARY = 5 * 1024 * 1024;

/** Repositories the user has granted the Glosa GitHub App access to. */
export async function listAccessibleRepos(gh: GitHubClient): Promise<RepoSummary[]> {
  const installations = await gh.paginate('GET /user/installations', { per_page: 100 });
  const lists = await Promise.all(
    installations.map((inst) =>
      gh.paginate('GET /user/installations/{installation_id}/repositories', {
        installation_id: inst.id,
        per_page: 100,
      }),
    ),
  );
  const repos = lists.flat().map((r): RepoSummary => ({
    id: Number(r.id),
    owner: r.owner.login,
    repo: r.name,
    fullName: r.full_name,
    description: r.description,
    private: r.private,
    defaultBranch: r.default_branch,
    updatedAt: r.updated_at ?? null,
  }));
  return repos.sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''));
}

export async function getRepo(gh: GitHubClient, ref: RepoRef): Promise<RepoSummary> {
  const { data: r } = await gh.request('GET /repos/{owner}/{repo}', { ...ref });
  return {
    id: Number(r.id),
    owner: r.owner.login,
    repo: r.name,
    fullName: r.full_name,
    description: r.description,
    private: r.private,
    defaultBranch: r.default_branch,
    updatedAt: r.updated_at,
  };
}

export async function getRepoTree(
  gh: GitHubClient,
  ref: RepoRef,
  branch: string,
): Promise<RepoTree> {
  let data;
  try {
    ({ data } = await gh.request('GET /repos/{owner}/{repo}/git/trees/{tree_sha}', {
      ...ref,
      tree_sha: branch,
      recursive: 'true',
    }));
  } catch (error) {
    // A repository with no versions yet has no tree: GitHub answers 409 ("empty") or 404.
    const status =
      typeof error === 'object' && error !== null && 'status' in error ? error.status : null;
    if (status === 409 || status === 404) return { root: [], truncated: false };
    throw error;
  }
  const entries = data.tree.flatMap((e): FlatEntry[] =>
    e.type === 'blob' || e.type === 'tree' || e.type === 'commit'
      ? [
          {
            path: e.path,
            type: e.type,
            sha: e.sha,
            mode: e.mode,
            ...(e.size !== undefined ? { size: e.size } : {}),
          },
        ]
      : [],
  );
  return { root: buildTree(entries), truncated: data.truncated };
}

/** Reads a file by its blob SHA. Blobs are immutable, so callers can cache this forever. */
export async function getFile(
  gh: GitHubClient,
  ref: RepoRef,
  path: string,
  sha: string,
): Promise<FileContent> {
  const { data } = await gh.request('GET /repos/{owner}/{repo}/git/blobs/{file_sha}', {
    ...ref,
    file_sha: sha,
  });
  const bytes = base64ToBytes(data.content);
  const kind = fileKind(path);

  if (kind !== 'image') {
    const text = decodeUtf8(bytes);
    if (text !== null) return { kind: 'text', path, sha, text };
  }
  return {
    kind: 'binary',
    path,
    sha,
    size: data.size ?? bytes.length,
    base64: bytes.length <= MAX_INLINE_BINARY ? data.content.replace(/\s/g, '') : null,
  };
}

/** Saves a Markdown file as a new version (a commit) on the given branch. */
export async function saveVersion(
  gh: GitHubClient,
  ref: RepoRef,
  params: { path: string; branch: string; text: string; baseSha: string | null; message: string },
): Promise<SavedVersion> {
  const { data } = await gh.request('PUT /repos/{owner}/{repo}/contents/{path}', {
    ...ref,
    path: params.path,
    branch: params.branch,
    message: params.message,
    content: encodeUtf8Base64(params.text),
    ...(params.baseSha ? { sha: params.baseSha } : {}),
  });
  const commitSha = data.commit.sha;
  const fileSha = data.content?.sha;
  if (!commitSha || !fileSha) throw new Error('GitHub did not return the new version.');
  return { commitSha, fileSha };
}

/** Marker file that lets Git keep an otherwise empty folder. Hidden in the file tree. */
export const FOLDER_KEEP_FILE = '.gitkeep';

/** Creates a new file. Fails with a 422 if the path already exists. */
async function createFile(
  gh: GitHubClient,
  ref: RepoRef,
  params: { path: string; branch: string; base64: string; message: string },
): Promise<SavedVersion> {
  const { data } = await gh.request('PUT /repos/{owner}/{repo}/contents/{path}', {
    ...ref,
    path: params.path,
    branch: params.branch,
    message: params.message,
    content: params.base64,
  });
  const commitSha = data.commit.sha;
  const fileSha = data.content?.sha;
  if (!commitSha || !fileSha) throw new Error('GitHub did not return the new file.');
  return { commitSha, fileSha };
}

export function createDocument(
  gh: GitHubClient,
  ref: RepoRef,
  params: { path: string; branch: string; text: string; message: string },
): Promise<SavedVersion> {
  return createFile(gh, ref, { ...params, base64: encodeUtf8Base64(params.text) });
}

/** Git has no empty folders, so a folder is created with a hidden .gitkeep file inside. */
export function createFolder(
  gh: GitHubClient,
  ref: RepoRef,
  params: { path: string; branch: string; message: string },
): Promise<SavedVersion> {
  return createFile(gh, ref, {
    path: joinPath(params.path, FOLDER_KEEP_FILE),
    branch: params.branch,
    base64: '',
    message: params.message,
  });
}

export function uploadAsset(
  gh: GitHubClient,
  ref: RepoRef,
  params: { path: string; branch: string; bytes: Uint8Array; message: string },
): Promise<SavedVersion> {
  return createFile(gh, ref, { ...params, base64: bytesToBase64(params.bytes) });
}

/** GitHub answers 422 when a branch moved on while we were preparing a commit. */
function isStaleBranch(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'status' in error && error.status === 422;
}

/**
 * Applies tree changes (moves, renames) as one commit on top of the branch's latest commit.
 * Never forces: if someone else saved in between, it retries once on top of their change.
 */
export async function commitTreeChanges(
  gh: GitHubClient,
  ref: RepoRef,
  params: { branch: string; entries: MoveEntry[]; message: string },
): Promise<string> {
  for (let attempt = 0; ; attempt++) {
    const { data: head } = await gh.request('GET /repos/{owner}/{repo}/branches/{branch}', {
      ...ref,
      branch: params.branch,
    });
    const { data: tree } = await gh.request('POST /repos/{owner}/{repo}/git/trees', {
      ...ref,
      base_tree: head.commit.commit.tree.sha,
      tree: params.entries,
    });
    const { data: commit } = await gh.request('POST /repos/{owner}/{repo}/git/commits', {
      ...ref,
      message: params.message,
      tree: tree.sha,
      parents: [head.commit.sha],
    });
    try {
      await gh.request('PATCH /repos/{owner}/{repo}/git/refs/{ref}', {
        ...ref,
        ref: `heads/${params.branch}`,
        sha: commit.sha,
        force: false,
      });
      return commit.sha;
    } catch (error) {
      if (attempt > 0 || !isStaleBranch(error)) throw error;
    }
  }
}

/**
 * The latest version (commit SHA) of a branch, or null when the repository has none yet.
 * Cheap to poll: unchanged answers are 304s thanks to ETag revalidation.
 */
export async function getBranchHead(
  gh: GitHubClient,
  ref: RepoRef,
  branch: string,
): Promise<string | null> {
  try {
    const { data } = await gh.request('GET /repos/{owner}/{repo}/git/ref/{ref}', {
      ...ref,
      ref: `heads/${branch}`,
    });
    return data.object.sha;
  } catch (error) {
    const status =
      typeof error === 'object' && error !== null && 'status' in error ? error.status : null;
    if (status === 404 || status === 409) return null;
    throw error;
  }
}

/** Versions that changed a file on a branch, newest first, one page at a time (1-based). */
export async function listFileHistory(
  gh: GitHubClient,
  ref: RepoRef,
  params: { path: string; branch: string; page: number; perPage?: number },
): Promise<HistoryPage> {
  const perPage = params.perPage ?? 30;
  const { data } = await gh.request('GET /repos/{owner}/{repo}/commits', {
    ...ref,
    path: params.path,
    sha: params.branch,
    page: params.page,
    per_page: perPage,
  });
  return {
    entries: data.map((c) => {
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
    }),
    hasMore: data.length === perPage,
  };
}

/** The repository's README as text, or null when it has none. */
export async function getReadme(gh: GitHubClient, ref: RepoRef): Promise<string | null> {
  try {
    const { data } = await gh.request('GET /repos/{owner}/{repo}/readme', { ...ref });
    return decodeUtf8(base64ToBytes(data.content));
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'status' in error && error.status === 404) {
      return null;
    }
    throw error;
  }
}

/** An account (personal or organization) where the Glosa GitHub App is installed. */
export interface AppInstallation {
  id: number;
  account: string;
  kind: 'user' | 'organization';
  avatarUrl: string | null;
  /** True when the app can see every repository of the account, including new ones. */
  allRepositories: boolean;
}

export async function listInstallations(gh: GitHubClient): Promise<AppInstallation[]> {
  const installations = await gh.paginate('GET /user/installations', { per_page: 100 });
  return installations.flatMap((inst): AppInstallation[] => {
    const account = inst.account;
    if (!account) return [];
    const login = 'login' in account ? account.login : account.slug;
    return [
      {
        id: inst.id,
        account: login,
        kind: 'login' in account && account.type === 'Organization' ? 'organization' : 'user',
        avatarUrl: account.avatar_url,
        allRepositories: inst.repository_selection === 'all',
      },
    ];
  });
}

/**
 * Creates a repository with a README, so it has a first version (and a default branch) from the
 * start. In the person's own account, or in an organization they belong to.
 */
export async function createRepository(
  gh: GitHubClient,
  params: {
    owner: string;
    ownerKind: 'user' | 'organization';
    name: string;
    description: string;
    private: boolean;
  },
): Promise<RepoSummary> {
  const body = {
    name: params.name,
    ...(params.description ? { description: params.description } : {}),
    private: params.private,
    auto_init: true,
  };
  const { data: r } =
    params.ownerKind === 'organization'
      ? await gh.request('POST /orgs/{org}/repos', { org: params.owner, ...body })
      : await gh.request('POST /user/repos', body);
  return {
    id: Number(r.id),
    owner: r.owner.login,
    repo: r.name,
    fullName: r.full_name,
    description: r.description,
    private: r.private,
    defaultBranch: r.default_branch,
    updatedAt: r.updated_at,
  };
}
