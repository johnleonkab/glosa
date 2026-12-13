import { useMemo } from 'react';
import { useParams, useSearchParams, useNavigate } from 'react-router';
import { useFileContent, useRepoTree } from '../../app/queries';
import { findFile } from '../../core/github/tree.ts';
import type { RepoRef } from '../../core/github/types.ts';
import {
  governs,
  parseSchema,
  schemaPathFor,
  type PropertiesSchema,
} from '../../core/markdown/schema.ts';

/** The properties format that governs a document, if its folder has one. */
export type FolderSchema =
  | { status: 'none' }
  | { status: 'loading' }
  | { status: 'ok'; path: string; schema: PropertiesSchema }
  | { status: 'invalid'; path: string; message: string };

export function useFolderSchema(repo: RepoRef, branch: string, documentPath: string): FolderSchema {
  const tree = useRepoTree(repo, branch).data;
  const path = schemaPathFor(documentPath);
  const node = tree ? findFile(tree.root, path) : undefined;
  const sha = node?.kind === 'file' ? node.sha : undefined;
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
    return governs(read.schema, documentPath)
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
