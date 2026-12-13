import { useQueries, useQueryClient } from '@tanstack/react-query';
import { usePlatform } from '../../app/platform-context';
import { queryKeys, useRepoTree } from '../../app/queries';
import { fileKind } from '../../core/files.ts';
import { getBranchHead, getFile } from '../../core/github/api.ts';
import { commitFiles, getFiles, type FileWrite } from '../../core/github/drafts.ts';
import { findFile } from '../../core/github/tree.ts';
import type {
  BlobMode,
  FileContent,
  RepoRef,
  TreeFile,
  TreeNode,
} from '../../core/github/types.ts';
import { splitMarkdown } from '../../core/markdown/document.ts';
import { readFrontmatterProperties } from '../../core/markdown/properties.ts';
import { dirname } from '../../core/paths.ts';

/** A document in a folder, with its properties read. */
export interface FolderDocument {
  path: string;
  sha: string;
  /** Undefined while loading. */
  text: string | undefined;
  frontmatter: string | null;
  /** Null when its frontmatter can't be read (broken YAML, TOML). */
  data: Record<string, unknown> | null;
}

/** Markdown files directly in a folder (not in its subfolders). */
export function folderDocuments(root: readonly TreeNode[], folder: string): TreeFile[] {
  const node = folder === '' ? null : findFile(root, folder);
  const children = folder === '' ? root : node?.kind === 'dir' ? node.children : [];
  return children.filter(
    (n): n is TreeFile => n.kind === 'file' && fileKind(n.path) === 'markdown',
  );
}

export function readDocument(path: string, sha: string, text: string | undefined): FolderDocument {
  if (text === undefined) return { path, sha, text, frontmatter: null, data: null };
  const { frontmatter } = splitMarkdown(text);
  const read = readFrontmatterProperties(frontmatter);
  return { path, sha, text, frontmatter, data: read.status === 'ok' ? read.data : null };
}

/** The Markdown documents of a folder with their properties, loaded from the current tree. */
export function useFolderDocuments(repo: RepoRef, branch: string, folder: string) {
  const { github } = usePlatform();
  const tree = useRepoTree(repo, branch).data;
  const files = tree ? folderDocuments(tree.root, folder) : [];
  const contents = useQueries({
    queries: files.map((f) => ({
      queryKey: queryKeys.blob(repo, f.sha),
      queryFn: () => getFile(github, repo, f.path, f.sha),
      staleTime: Infinity,
    })),
  });
  const documents = files.map((f, i) => {
    const content = contents[i]?.data;
    return readDocument(f.path, f.sha, content?.kind === 'text' ? content.text : undefined);
  });
  return {
    documents,
    loading: !tree || contents.some((c) => c.isPending),
    truncated: tree?.truncated ?? false,
  };
}

type Client = ReturnType<typeof usePlatform>['github'];
type Cache = ReturnType<typeof useQueryClient>;

/** A folder's documents as they are in the draft's latest version (read fresh, not cached). */
export async function loadFolder(
  github: Client,
  queryClient: Cache,
  repo: RepoRef,
  branch: string,
  folder: string,
): Promise<{ head: string; documents: (FolderDocument & { mode: BlobMode })[] }> {
  const head = await getBranchHead(github, repo, branch);
  if (!head) throw new Error('The draft has no versions.');
  const { files } = await queryClient.query({
    queryKey: queryKeys.files(repo, head),
    queryFn: () => getFiles(github, repo, head),
    staleTime: Infinity,
  });
  const documents: (FolderDocument & { mode: BlobMode })[] = [];
  for (const [path, entry] of files) {
    if (dirname(path) !== folder || fileKind(path) !== 'markdown') continue;
    const content = await queryClient.query<FileContent>({
      queryKey: queryKeys.blob(repo, entry.sha),
      queryFn: () => getFile(github, repo, path, entry.sha),
      staleTime: Infinity,
    });
    if (content.kind !== 'text') continue;
    documents.push({ ...readDocument(path, entry.sha, content.text), mode: entry.mode });
  }
  return { head, documents };
}

/**
 * Rewrites documents of a folder as one version, on top of the draft's latest version, so nobody's
 * work is overwritten. `change` returns a document's new text, or null to leave it.
 * Throws DraftMovedError if someone saved in between.
 */
export async function writeFolder(
  github: Client,
  queryClient: Cache,
  repo: RepoRef,
  branch: string,
  params: {
    folder: string;
    change: (doc: FolderDocument) => string | null;
    /** Other files to write in the same version (the format itself). */
    extra?: FileWrite[] | ((documents: FolderDocument[]) => FileWrite[]);
    message: string;
  },
): Promise<{ changed: number }> {
  const { head, documents } = await loadFolder(github, queryClient, repo, branch, params.folder);
  const extra = typeof params.extra === 'function' ? params.extra(documents) : (params.extra ?? []);
  const writes: FileWrite[] = [...extra];
  for (const doc of documents) {
    const next = params.change(doc);
    if (next !== null && next !== doc.text)
      writes.push({ path: doc.path, mode: doc.mode, content: next });
  }
  if (writes.length > 0) {
    await commitFiles(github, repo, { branch, head, writes, message: params.message });
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.head(repo, branch) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.tree(repo, branch) }),
    ]);
  }
  return { changed: writes.length - extra.length };
}

export function useFolderWrite(repo: RepoRef, branch: string) {
  const { github } = usePlatform();
  const queryClient = useQueryClient();
  return (params: Parameters<typeof writeFolder>[4]) =>
    writeFolder(github, queryClient, repo, branch, params);
}

/** A document's text with a new frontmatter block; the body stays byte for byte. */
export function withFrontmatter(doc: FolderDocument, frontmatter: string | null): string {
  const text = doc.text ?? '';
  const body = text.slice((doc.frontmatter ?? '').length);
  return (frontmatter ?? '') + body;
}
