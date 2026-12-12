import { base64ToBytes, bytesToBase64, decodeUtf8, encodeUtf8Base64 } from '../encoding.ts';
import { fileKind } from '../files.ts';
import { joinPath } from '../paths.ts';
import type { GitHubClient } from './client.ts';
import { buildTree, type FlatEntry } from './tree.ts';
import type { FileContent, RepoRef, RepoSummary, RepoTree, SavedVersion } from './types.ts';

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
  const { data } = await gh.request('GET /repos/{owner}/{repo}/git/trees/{tree_sha}', {
    ...ref,
    tree_sha: branch,
    recursive: 'true',
  });
  const entries = data.tree.flatMap((e): FlatEntry[] =>
    e.type === 'blob' || e.type === 'tree' || e.type === 'commit'
      ? [
          {
            path: e.path,
            type: e.type,
            sha: e.sha,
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
