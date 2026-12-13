import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import {
  getBranchHead,
  getFile,
  getRepo,
  getRepoTree,
  listAccessibleRepos,
  getReadme,
  listInstallations,
  listFileHistory,
} from '../core/github/api.ts';
import { compareDrafts, getFiles, listDrafts } from '../core/github/drafts.ts';
import type { RepoRef } from '../core/github/types.ts';
import { documentPreview } from '../core/markdown/preview.ts';
import { usePlatform } from './platform-context';

export const queryKeys = {
  config: ['config'] as const,
  session: ['session'] as const,
  repos: ['repos'] as const,
  installations: ['installations'] as const,
  repo: (r: RepoRef) => ['repo', r.owner, r.repo] as const,
  readme: (r: RepoRef) => ['readme', r.owner, r.repo] as const,
  head: (r: RepoRef, branch: string) => ['head', r.owner, r.repo, branch] as const,
  tree: (r: RepoRef, branch: string) => ['tree', r.owner, r.repo, branch] as const,
  blob: (r: RepoRef, sha: string) => ['blob', r.owner, r.repo, sha] as const,
  drafts: (r: RepoRef, branch: string) => ['drafts', r.owner, r.repo, branch] as const,
  history: (r: RepoRef, branch: string, path: string) =>
    ['history', r.owner, r.repo, branch, path] as const,
  /** Drafts on GitHub (branches). Not `drafts`, which are unsaved changes on this device. */
  branches: (r: RepoRef) => ['branches', r.owner, r.repo] as const,
  compare: (r: RepoRef, base: string, head: string) =>
    ['compare', r.owner, r.repo, base, head] as const,
  files: (r: RepoRef, commitSha: string) => ['files', r.owner, r.repo, commitSha] as const,
};

export function usePublicConfig() {
  const { config } = usePlatform();
  return useQuery({ queryKey: queryKeys.config, queryFn: config, staleTime: Infinity });
}

export function useSession() {
  const { auth } = usePlatform();
  return useQuery({ queryKey: queryKeys.session, queryFn: () => auth.getSession() });
}

export function useRepos() {
  const { github } = usePlatform();
  return useQuery({ queryKey: queryKeys.repos, queryFn: () => listAccessibleRepos(github) });
}

export function useRepo(ref: RepoRef) {
  const { github } = usePlatform();
  return useQuery({ queryKey: queryKeys.repo(ref), queryFn: () => getRepo(github, ref) });
}

export function useRepoTree(ref: RepoRef, branch: string | undefined) {
  const { github } = usePlatform();
  return useQuery({
    queryKey: queryKeys.tree(ref, branch ?? ''),
    queryFn: () => getRepoTree(github, ref, branch ?? ''),
    enabled: branch !== undefined,
  });
}

/** How often to look for versions saved elsewhere (other people, Claude, github.com). */
const HEAD_POLL_MS = 10_000;

/**
 * The branch's latest version, checked every few seconds while the page is visible.
 * When it moves, the file tree and history refresh, so open documents see the new versions.
 */
export function useBranchHead(ref: RepoRef, branch: string | undefined) {
  const { github } = usePlatform();
  return useQuery({
    queryKey: queryKeys.head(ref, branch ?? ''),
    queryFn: () => getBranchHead(github, ref, branch ?? ''),
    enabled: branch !== undefined,
    staleTime: 0,
    refetchInterval: HEAD_POLL_MS,
    refetchOnWindowFocus: true,
  });
}

/** Blobs are addressed by content hash, so they never go stale. */
export function useFileContent(ref: RepoRef, path: string, sha: string | undefined) {
  const { github } = usePlatform();
  return useQuery({
    queryKey: queryKeys.blob(ref, sha ?? ''),
    queryFn: () => getFile(github, ref, path, sha ?? ''),
    enabled: sha !== undefined,
    staleTime: Infinity,
    gcTime: 30 * 60 * 1000,
  });
}

/** Paths with unsaved changes kept on this device, for the file tree and tabs. */
export function useDraftPaths(ref: RepoRef, branch: string | undefined) {
  const { drafts } = usePlatform();
  return useQuery({
    queryKey: queryKeys.drafts(ref, branch ?? ''),
    queryFn: async () => new Set(await drafts.listForBranch(ref, branch ?? '')),
    enabled: branch !== undefined,
    staleTime: Infinity,
  });
}

/** Saved versions of one file, newest first, loaded 30 at a time. */
export function useFileHistory(ref: RepoRef, branch: string, path: string, enabled: boolean) {
  const { github } = usePlatform();
  return useInfiniteQuery({
    queryKey: queryKeys.history(ref, branch, path),
    queryFn: ({ pageParam }) => listFileHistory(github, ref, { path, branch, page: pageParam }),
    initialPageParam: 1,
    getNextPageParam: (last, pages) => (last.hasMore ? pages.length + 1 : undefined),
    enabled,
  });
}

/** Title and first lines of a repository's README, for its thumbnail. Null without a README. */
export function useReadmePreview(ref: RepoRef, enabled: boolean) {
  const { github } = usePlatform();
  return useQuery({
    queryKey: queryKeys.readme(ref),
    queryFn: async () => {
      const text = await getReadme(github, ref);
      return text === null ? null : documentPreview(text);
    },
    enabled,
    staleTime: 10 * 60 * 1000,
    retry: false,
  });
}

/** Accounts where the Glosa app is installed (where new spaces can be created). */
export function useInstallations(enabled: boolean) {
  const { github } = usePlatform();
  return useQuery({
    queryKey: queryKeys.installations,
    queryFn: () => listInstallations(github),
    enabled,
    staleTime: 5 * 60_000,
  });
}

/**
 * Every draft of a space (GitHub branches), refreshed every `everyMs` while the page is visible.
 * Unchanged lists come back as cheap 304s (ETag), so frequent checks cost nothing.
 */
export function useDraftList(ref: RepoRef, enabled = true, everyMs = 60_000) {
  const { github } = usePlatform();
  return useQuery({
    queryKey: queryKeys.branches(ref),
    queryFn: () => listDrafts(github, ref),
    enabled,
    refetchInterval: everyMs,
    refetchOnWindowFocus: true,
  });
}

const isVersion = (name: string | undefined) => name !== undefined && /^[0-9a-f]{40}$/.test(name);

/**
 * What `head` has that `base` lacks. Pass versions (commit SHAs) to cache the answer for good,
 * or draft names for an answer that refreshes.
 */
export function useComparison(ref: RepoRef, base: string | undefined, head: string | undefined) {
  const { github } = usePlatform();
  return useQuery({
    queryKey: queryKeys.compare(ref, base ?? '', head ?? ''),
    queryFn: () => compareDrafts(github, ref, base ?? '', head ?? ''),
    enabled: base !== undefined && head !== undefined && base !== head,
    staleTime: isVersion(base) && isVersion(head) ? Infinity : 30_000,
  });
}

/** Every file of one version, by path. Versions never change. */
export function useVersionFiles(ref: RepoRef, commitSha: string | undefined) {
  const { github } = usePlatform();
  return useQuery({
    queryKey: queryKeys.files(ref, commitSha ?? ''),
    queryFn: () => getFiles(github, ref, commitSha ?? ''),
    enabled: commitSha !== undefined,
    staleTime: Infinity,
    gcTime: 10 * 60 * 1000,
  });
}
