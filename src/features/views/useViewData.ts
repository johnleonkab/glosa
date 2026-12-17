import { useQueries } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePlatform } from '../../app/platform-context';
import { queryKeys, useFileContent, useRepoTree } from '../../app/queries';
import { fileKind } from '../../core/files.ts';
import { getFile } from '../../core/github/api.ts';
import type { RepoRef } from '../../core/github/types.ts';
import {
  fieldAt,
  formatFor,
  governs,
  inferSchema,
  parseSchema,
  type FieldType,
  type PropertiesSchema,
} from '../../core/markdown/schema.ts';
import { isClean, type PendingView } from '../../core/views/pending.ts';
import {
  FILE_PROPERTIES,
  isInside,
  sourceFolder,
  sourceFormat,
  type Row,
  type ViewFile,
} from '../../core/views/view.ts';
import { allFiles, readDocument, type FolderDocument } from '../properties/folder';

/** More documents than this and a view only shows the first ones. */
export const VIEW_LIMIT = 500;

export interface ViewRow extends Row {
  sha: string;
  document: FolderDocument;
}

/** What a property is, for the right cell editor; null for the file's own name and folder. */
export interface PropertyKind {
  type: FieldType;
  options: string[];
}

export type ViewFormat =
  | { status: 'none' }
  | { status: 'loading' }
  | { status: 'ok'; path: string; schema: PropertiesSchema }
  | { status: 'invalid'; path: string };

/**
 * The documents a view shows (Markdown under its folder, and those its format governs when it
 * names one), with their properties read from the draft's current files.
 */
export function useViewData(repo: RepoRef, branch: string, viewPath: string, file: ViewFile) {
  const { github } = usePlatform();
  const tree = useRepoTree(repo, branch).data;
  const folder = sourceFolder(viewPath, file);
  const formatPath = sourceFormat(viewPath, file);

  const everything = useMemo(() => (tree ? allFiles(tree.root) : []), [tree]);
  const shas = useMemo(() => new Map(everything.map((f) => [f.path, f.sha])), [everything]);
  const formatContent = useFileContent(
    repo,
    formatPath ?? '',
    formatPath ? shas.get(formatPath) : undefined,
  );

  const format = useMemo((): ViewFormat => {
    if (!formatPath) return { status: 'none' };
    if (!tree || formatContent.isPending) {
      return shas.has(formatPath) || !tree
        ? { status: 'loading' }
        : { status: 'invalid', path: formatPath };
    }
    const data = formatContent.data;
    if (data?.kind !== 'text') return { status: 'invalid', path: formatPath };
    const read = parseSchema(data.text);
    return read.status === 'ok'
      ? { status: 'ok', path: formatPath, schema: read.schema }
      : { status: 'invalid', path: formatPath };
  }, [formatPath, tree, shas, formatContent.isPending, formatContent.data]);

  const candidates = useMemo(
    () =>
      everything.filter((f) => {
        if (fileKind(f.path) !== 'markdown' || !isInside(folder, f.path)) return false;
        if (!formatPath) return true;
        if (formatFor(f.path, (p) => shas.has(p)) !== formatPath) return false;
        return format.status !== 'ok' || governs(format.schema, formatPath, f.path);
      }),
    [everything, folder, formatPath, shas, format],
  );
  const files = candidates.slice(0, VIEW_LIMIT);

  const contents = useQueries({
    queries: files.map((f) => ({
      queryKey: queryKeys.blob(repo, f.sha),
      queryFn: () => getFile(github, repo, f.path, f.sha),
      staleTime: Infinity,
    })),
  });

  const rows: ViewRow[] = files.map((f, i) => {
    const content = contents[i]?.data;
    const document = readDocument(
      f.path,
      f.sha,
      content?.kind === 'text' ? content.text : undefined,
    );
    return { path: f.path, sha: f.sha, data: document.data, document };
  });

  const loadedCount = contents.filter((c) => !c.isPending).length;
  const loading = !tree || format.status === 'loading' || loadedCount < files.length;

  // The kinds come from the format when there is one, otherwise from the values themselves.
  const schema =
    format.status === 'ok'
      ? format.schema
      : inferSchema(rows.flatMap((r) => (r.data ? [r.data] : [])));

  const kindOf = (property: string): PropertyKind | null => {
    if ((FILE_PROPERTIES as readonly string[]).includes(property)) return null;
    const field =
      schema.fields.find((f) => f.key === property) ?? fieldAt(schema.fields, property.split('.'));
    return field ? { type: field.type, options: field.options } : { type: 'text', options: [] };
  };

  /** Every property the documents have (the format's, in its order, or the ones found). */
  const properties = schema.fields.map((f) => f.key);

  return {
    rows,
    loading,
    loaded: loadedCount,
    total: files.length,
    /** More documents matched than a view shows. */
    limited: candidates.length > VIEW_LIMIT,
    truncated: tree?.truncated ?? false,
    folder,
    format,
    properties,
    kindOf,
  };
}

const STORE_DELAY_MS = 300;

/**
 * Unsaved changes made in a view, kept on this device. `update` applies a change right away and
 * stores it shortly after; `clear` forgets them (after saving, or when discarding).
 */
export function usePendingView(repo: RepoRef, branch: string, path: string, fileSha: string) {
  const { pendingViews } = usePlatform();
  const loc = useMemo(() => ({ ...repo, branch, path }), [repo, branch, path]);
  const [pending, setPending] = useState<PendingView | null | undefined>(undefined);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    void pendingViews.get(loc).then((stored) => {
      if (!cancelled) setPending(stored ?? null);
    });
    return () => {
      cancelled = true;
      clearTimeout(timer.current);
    };
  }, [pendingViews, loc]);

  const empty = useCallback(
    (): PendingView => ({ file: null, values: {}, baseSha: fileSha, updatedAt: Date.now() }),
    [fileSha],
  );

  const update = useCallback(
    (change: (current: PendingView) => PendingView) => {
      setPending((current) => {
        const next = change(current ?? empty());
        clearTimeout(timer.current);
        timer.current = setTimeout(() => {
          void (isClean(next) ? pendingViews.discard(loc) : pendingViews.put(loc, next));
        }, STORE_DELAY_MS);
        return isClean(next) ? null : next;
      });
    },
    [empty, pendingViews, loc],
  );

  const clear = useCallback(async () => {
    clearTimeout(timer.current);
    await pendingViews.discard(loc);
    setPending(null);
  }, [pendingViews, loc]);

  return { ready: pending !== undefined, pending: pending ?? null, update, clear };
}
