import { useMemo } from 'react';
import { useParams, useSearchParams, useNavigate } from 'react-router';
import { useFileContent, useRepoTree } from '../../app/queries';
import type { RepoRef } from '../../core/github/types.ts';
import {
  formatFor,
  governs,
  parseSchema,
  type PropertiesSchema,
} from '../../core/markdown/schema.ts';
import { allFiles } from './folder';

/** The properties format that governs a document (the nearest, see formatFor), if any. */
export type FolderSchema =
  | { status: 'none' }
  | { status: 'loading' }
  | { status: 'ok'; path: string; schema: PropertiesSchema }
  | { status: 'invalid'; path: string; message: string };

export function useFolderSchema(repo: RepoRef, branch: string, documentPath: string): FolderSchema {
  const tree = useRepoTree(repo, branch).data;
  const files = useMemo(
    () => new Map((tree ? allFiles(tree.root) : []).map((f) => [f.path, f.sha])),
    [tree],
  );
  const path = formatFor(documentPath, (p) => files.has(p)) ?? '';
  const sha = path ? files.get(path) : undefined;
  const content = useFileContent(repo, path, sha);
  const text = content.data?.kind === 'text' ? content.data.text : null;

  return useMemo((): FolderSchema => {
    if (!tree) return { status: 'loading' };
    if (!sha) return { status: 'none' };
    if (content.isError) return { status: 'invalid', path, message: 'unreadable' };
    if (text === null)
      return content.isPending
        ? { status: 'loading' }
        : { status: 'invalid', path, message: 'binary' };
    const read = parseSchema(text);
    if (read.status === 'invalid') return { status: 'invalid', path, message: read.message };
    return governs(read.schema, path, documentPath)
      ? { status: 'ok', path, schema: read.schema }
      : { status: 'none' };
  }, [tree, sha, text, content.isError, content.isPending, path, documentPath]);
}

/** Opens a file of the space in a tab, staying in the same draft. */
export function useOpenFile(): (path: string) => void {
  const { owner = '', repo = '' } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const ref = params.get('ref');
  return (path) => {
    const query = ref ? `?ref=${encodeURIComponent(ref)}` : '';
    void navigate(`/${owner}/${repo}/${path.split('/').map(encodeURIComponent).join('/')}${query}`);
  };
}
