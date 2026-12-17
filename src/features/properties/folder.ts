import { useQueries, useQueryClient } from '@tanstack/react-query';
import { usePlatform } from '../../app/platform-context';
import { queryKeys, useRepoTree } from '../../app/queries';
import { fileKind } from '../../core/files.ts';
import { getBranchHead, getFile } from '../../core/github/api.ts';
import { commitFiles, getFiles, type FileWrite } from '../../core/github/drafts.ts';
import type {
  BlobMode,
  FileContent,
  RepoRef,
  TreeFile,
  TreeNode,
} from '../../core/github/types.ts';
import { splitMarkdown } from '../../core/markdown/document.ts';
import { readFrontmatterProperties } from '../../core/markdown/properties.ts';
import { formatFor } from '../../core/markdown/schema.ts';

/** A document a format governs, with its properties read. */
export interface FolderDocument {
  path: string;
  sha: string;
  /** Undefined while loading. */
  text: string | undefined;
  frontmatter: string | null;
  /** Null when its frontmatter can't be read (broken YAML, TOML). */
  data: Record<string, unknown> | null;
}

/** Every file of a tree, at any depth. */
export function allFiles(nodes: readonly TreeNode[]): TreeFile[] {
  return nodes.flatMap((n) => (n.kind === 'file' ? [n] : allFiles(n.children)));
}

/**
 * The Markdown documents a format applies to, among `paths`: those whose nearest format it is
 * (exclusions aside, see governs). `creating`: the format doesn't exist yet, count it as if it did.
 */
export function documentsOf(
  formatPath: string,
  paths: Iterable<string>,
  creating = false,
): string[] {
  const all = new Set(paths);
  if (creating) all.add(formatPath);
  return [...all].filter(
    (p) => fileKind(p) === 'markdown' && formatFor(p, (x) => all.has(x)) === formatPath,
  );
}

export function readDocument(path: string, sha: string, text: string | undefined): FolderDocument {
  if (text === undefined) return { path, sha, text, frontmatter: null, data: null };
  const { frontmatter } = splitMarkdown(text);
  const read = readFrontmatterProperties(frontmatter);
  return { path, sha, text, frontmatter, data: read.status === 'ok' ? read.data : null };
}

/** The documents a format applies to, with their properties, loaded from the current tree. */
export function useFormatDocuments(repo: RepoRef, branch: string, formatPath: string) {
  const { github } = usePlatform();
  const tree = useRepoTree(repo, branch).data;
  const everything = tree ? allFiles(tree.root) : [];
  const wanted = new Set(
    documentsOf(
      formatPath,
      everything.map((f) => f.path),
    ),
  );
  const files = everything.filter((f) => wanted.has(f.path));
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

/** Thrown when the space is too big to list every file, so some documents could be missed. */
export class TooManyFilesError extends Error {
  constructor() {
    super('The space has too many files to list.');
    this.name = 'TooManyFilesError';
  }
}

/**
 * Documents as they are in the draft's latest version (read fresh, not cached): those a format
 * governs (`{ format }`), or the given `{ paths }`.
 */
export async function loadDocuments(
  github: Client,
  queryClient: Cache,
  repo: RepoRef,
  branch: string,
  which: { format: string; creating?: boolean } | { paths: readonly string[] },
): Promise<{ head: string; documents: (FolderDocument & { mode: BlobMode })[] }> {
  const head = await getBranchHead(github, repo, branch);
  if (!head) throw new Error('The draft has no versions.');
  const { files, truncated } = await queryClient.query({
    queryKey: queryKeys.files(repo, head),
    queryFn: () => getFiles(github, repo, head),
    staleTime: Infinity,
  });
  if (truncated) throw new TooManyFilesError();
  const documents: (FolderDocument & { mode: BlobMode })[] = [];
  const paths =
    'paths' in which ? which.paths : documentsOf(which.format, files.keys(), which.creating);
  for (const path of paths) {
    const entry = files.get(path);
    if (!entry) continue;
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
 * Rewrites documents (a format's, or the given paths) as one version, on top of the draft's latest version, so
 * nobody's work is overwritten. `change` returns a document's new text, or null to leave it.
 * Throws DraftMovedError if someone saved in between.
 */
export async function writeDocuments(
  github: Client,
  queryClient: Cache,
  repo: RepoRef,
  branch: string,
  params: {
    /** Path of the format whose documents are rewritten. */
    format?: string;
    /** The format is being created in this same version. */
    creating?: boolean;
    /** Or exactly these documents. */
    paths?: readonly string[];
    change: (doc: FolderDocument) => string | null;
    /** Other files to write in the same version (the format itself). */
    extra?: FileWrite[] | ((documents: FolderDocument[]) => FileWrite[]);
    message: string;
  },
): Promise<{ changed: number }> {
  const { head, documents } = await loadDocuments(
    github,
    queryClient,
    repo,
    branch,
    params.paths
      ? { paths: params.paths }
      : { format: params.format ?? '', creating: params.creating ?? false },
  );
  const extra = typeof params.extra === 'function' ? params.extra(documents) : (params.extra ?? []);
  const writes: FileWrite[] = [...extra];
  for (const doc of documents) {
    const next = params.change(doc);
    if (next !== null && next !== doc.text) {
      writes.push({ path: doc.path, mode: doc.mode, content: next });
    }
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

export function useDocumentsWrite(repo: RepoRef, branch: string) {
  const { github } = usePlatform();
  const queryClient = useQueryClient();
  return (params: Parameters<typeof writeDocuments>[4]) =>
    writeDocuments(github, queryClient, repo, branch, params);
}

/** A document's text with a new frontmatter block; the body stays byte for byte. */
export function withFrontmatter(doc: FolderDocument, frontmatter: string | null): string {
  const text = doc.text ?? '';
  const body = text.slice((doc.frontmatter ?? '').length);
  return (frontmatter ?? '') + body;
}
