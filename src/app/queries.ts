import { useQuery } from '@tanstack/react-query';
import { getFile, getRepo, getRepoTree, listAccessibleRepos } from '../core/github/api.ts';
import type { RepoRef } from '../core/github/types.ts';
import { fetchPublicConfig } from '../platform/web/auth';
import { usePlatform } from './platform-context';

export const queryKeys = {
  config: ['config'] as const,
  session: ['session'] as const,
  repos: ['repos'] as const,
  repo: (r: RepoRef) => ['repo', r.owner, r.repo] as const,
  tree: (r: RepoRef, branch: string) => ['tree', r.owner, r.repo, branch] as const,
  blob: (r: RepoRef, sha: string) => ['blob', r.owner, r.repo, sha] as const,
  drafts: (r: RepoRef, branch: string) => ['drafts', r.owner, r.repo, branch] as const,
};

export function usePublicConfig() {
  return useQuery({ queryKey: queryKeys.config, queryFn: fetchPublicConfig, staleTime: Infinity });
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
