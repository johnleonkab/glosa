import { useQueryClient } from '@tanstack/react-query';
import { track } from '../../platform/web/analytics';
import { createContext, useContext, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { usePlatform } from '../../app/platform-context';
import { moveThreads, type CommentThread } from '../../core/comments/github.ts';
import { commentKeys } from '../comments/useComments';
import { queryKeys } from '../../app/queries';
import { bytesToBase64 } from '../../core/encoding.ts';
import { mimeForImage } from '../../core/files.ts';
import {
  createDocument as apiCreateDocument,
  createFolder as apiCreateFolder,
  FOLDER_KEEP_FILE,
  commitTreeChanges,
  getFile,
  uploadAsset,
} from '../../core/github/api.ts';
import { buildDeleteEntries, buildMoveEntries, findFile } from '../../core/github/tree.ts';
import { editFrontmatter } from '../../core/markdown/frontmatter.ts';
import {
  fillMissing,
  governs,
  inferSchema,
  parseSchema,
  formatFor,
  NAMED_FORMAT_SUFFIX,
  SCHEMA_FILE,
  startValue,
  stringifySchema,
  type PropertiesSchema,
} from '../../core/markdown/schema.ts';
import { allFiles, withFrontmatter, writeDocuments } from '../properties/folder';
import { starterView, stringifyView, VIEW_SUFFIX } from '../../core/views/view.ts';

const EMPTY_FORMAT: PropertiesSchema = { fields: [], exclude: [], extra: {} };
import type { FileContent, RepoRef, RepoTree } from '../../core/github/types.ts';
import {
  assetFileName,
  basename,
  dirname,
  joinPath,
  relativeFromDocument,
  resolveFromDocument,
  titleFromFileName,
  withMarkdownExtension,
} from '../../core/paths.ts';

export const IMAGE_TYPES = [
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'image/avif',
  'image/svg+xml',
];
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
/** Uploaded images go to this folder, next to the document that uses them. */
export const ASSET_FOLDER = 'assets';

export class RenameError extends Error {
  /** truncated: the repository is too large to list every file inside the folder. */
  readonly reason: 'truncated' | 'missing';
  constructor(reason: RenameError['reason']) {
    super(`Rename refused: ${reason}`);
    this.name = 'RenameError';
    this.reason = reason;
  }
}

export class UploadError extends Error {
  readonly reason: 'type' | 'size';
  constructor(reason: UploadError['reason']) {
    super(`Image rejected: ${reason}`);
    this.name = 'UploadError';
    this.reason = reason;
  }
}

/** GitHub answers 422 when creating a path that already exists. */
export function isAlreadyExists(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'status' in error && error.status === 422;
}

export interface UploadedImage {
  src: string;
  alt: string;
}

export interface WorkspaceActions {
  repo: RepoRef;
  branch: string;
  /** Returns the new document's path. */
  createDocument: (folder: string, name: string) => Promise<string>;
  /** Returns the new folder's path. */
  createFolder: (folder: string, name: string) => Promise<string>;
  /**
   * Creates a properties format from the properties its documents already use, and adds to each
   * document what it lacks. Without `documentName` it covers the folder's own .md files; with
   * one ("intent.md"), every document of that name in the folder and below. Returns its path.
   */
  createFormat: (folder: string, documentName: string | null) => Promise<string>;
  /**
   * Creates a view file (`<name>.view.glosa.yaml`) showing the folder's documents, using the
   * folder's properties format when it has one. Returns its path.
   */
  createView: (folder: string, name: string) => Promise<string>;
  /**
   * Deletes a file, or a folder with everything inside, in one version. Unsaved changes and
   * unpublished comments on this device for those files go too.
   */
  remove: (path: string) => Promise<void>;
  /** Moves a file or folder (with everything inside) into `folder`, in one version. Returns the new path. */
  move: (path: string, folder: string) => Promise<string>;
  /** Renames a file or folder in one version. Returns the new path. */
  rename: (path: string, newName: string) => Promise<string>;
  uploadImage: (file: File, documentPath: string) => Promise<UploadedImage>;
  /** Turns an image path written in a document into something an <img> can show. */
  resolveImage: (documentPath: string, src: string) => Promise<string | null>;
}

export const WorkspaceContext = createContext<WorkspaceActions | null>(null);

export function useWorkspace(): WorkspaceActions {
  const value = useContext(WorkspaceContext);
  if (!value) throw new Error('useWorkspace must be used inside a workspace.');
  return value;
}

export function useWorkspaceActions(repo: RepoRef, branch: string): WorkspaceActions {
  const { github, drafts, pendingComments } = usePlatform();
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  // Images uploaded in this session, by path, so they show before the tree refreshes.
  const uploaded = useRef(new Map<string, string>());
  const { owner, repo: name } = repo;

  return useMemo(() => {
    const ref = { owner, repo: name };
    const treeKey = queryKeys.tree(ref, branch);
    const refreshTree = () => queryClient.invalidateQueries({ queryKey: treeKey });

    /** Refreshes the file list until a new path shows up (GitHub can take a moment). */
    /** Refreshes the file list until a path shows up, or is gone (GitHub can take a moment). */
    const waitForPath = async (path: string, present = true) => {
      for (let attempt = 0; attempt < 5; attempt++) {
        await refreshTree();
        const tree = queryClient.getQueryData<RepoTree>(treeKey);
        if (tree && (findFile(tree.root, path) !== undefined) === present) return;
        await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
      }
    };

    /** A new document's properties block, when its folder has a format. */
    const formatFrontmatter = async (documentPath: string): Promise<string | null> => {
      const tree = queryClient.getQueryData<RepoTree>(treeKey);
      if (!tree) return null;
      const files = new Map(allFiles(tree.root).map((f) => [f.path, f]));
      const formatPath = formatFor(documentPath, (p) => files.has(p));
      const node = formatPath ? files.get(formatPath) : undefined;
      if (!node || !formatPath) return null;
      try {
        const content = await queryClient.query({
          queryKey: queryKeys.blob(ref, node.sha),
          queryFn: () => getFile(github, ref, node.path, node.sha),
          staleTime: Infinity,
        });
        if (content.kind !== 'text') return null;
        const read = parseSchema(content.text);
        if (read.status !== 'ok' || !governs(read.schema, formatPath, documentPath)) return null;
        return editFrontmatter(
          null,
          read.schema.fields.map((f) => ({ kind: 'set', path: [f.key], value: startValue(f) })),
        );
      } catch {
        return null;
      }
    };

    /**
     * Moves a file or folder (with everything inside) to `target` as one version. Unsaved
     * changes, unpublished comments and open conversations follow it.
     */
    const relocate = async (path: string, target: string, message: string): Promise<string> => {
      const tree = queryClient.getQueryData<RepoTree>(treeKey);
      // With a truncated listing some files inside a folder would be left behind.
      if (tree?.truncated) throw new RenameError('truncated');
      const entries = tree ? buildMoveEntries(tree.root, path, target) : [];
      if (entries.length === 0) throw new RenameError('missing');
      await commitTreeChanges(github, ref, { branch, entries, message });
      await drafts.move(ref, branch, path, target);
      await pendingComments.move(ref, branch, path, target);
      // Open conversations follow the document (best effort: a failure only detaches them).
      const threads = queryClient.getQueryData<CommentThread[]>(commentKeys.threads(ref)) ?? [];
      await moveThreads(github, ref, threads, path, target).catch(() => undefined);
      void queryClient.invalidateQueries({ queryKey: commentKeys.threads(ref) });
      void queryClient.invalidateQueries({ queryKey: ['pending-comments', owner, name] });
      void queryClient.invalidateQueries({ queryKey: queryKeys.drafts(ref, branch) });
      await waitForPath(target);
      return target;
    };

    return {
      repo: ref,
      branch,

      async createDocument(folder, fileName) {
        const file = withMarkdownExtension(fileName);
        const path = joinPath(folder, file);
        await apiCreateDocument(github, ref, {
          path,
          branch,
          text: `${(await formatFrontmatter(path)) ?? ''}# ${titleFromFileName(file)}\n`,
          message: t('commits.createDocument', { path }),
        });
        await waitForPath(path);
        return path;
      },

      async createFolder(folder, folderName) {
        const path = joinPath(folder, folderName.trim());
        await apiCreateFolder(github, ref, {
          path,
          branch,
          message: t('commits.createFolder', { path }),
        });
        await waitForPath(path);
        return path;
      },

      async createFormat(folder, documentName) {
        const stem = documentName?.replace(/\.[^.]+$/, '').trim() ?? '';
        const path = joinPath(folder, stem ? `${stem}${NAMED_FORMAT_SUFFIX}` : SCHEMA_FILE);
        const where = folder || t('format.root');
        const name = stem ? t('format.namedScope', { name: `${stem}.md`, folder: where }) : where;
        // Read from the documents first (extra), then used to fill each one (change).
        let schema: PropertiesSchema = EMPTY_FORMAT;
        await writeDocuments(github, queryClient, ref, branch, {
          format: path,
          creating: true,
          message: t('commits.createFormat', { folder: name }),
          extra: (documents) => {
            schema = inferSchema(
              documents.flatMap((d) =>
                d.data && governs(EMPTY_FORMAT, path, d.path) ? [d.data] : [],
              ),
            );
            return [{ path, mode: '100644', content: stringifySchema(schema, path) }];
          },
          change: (doc) => {
            if (!doc.data || !governs(schema, path, doc.path)) return null;
            const edits = fillMissing(schema, doc.data);
            if (edits.length === 0) return null;
            try {
              return withFrontmatter(doc, editFrontmatter(doc.frontmatter, edits));
            } catch {
              return null;
            }
          },
        });
        await waitForPath(path);
        return path;
      },

      async createView(folder, viewName) {
        const path = joinPath(folder, `${viewName.trim()}${VIEW_SUFFIX}`);
        const tree = queryClient.getQueryData<RepoTree>(treeKey);
        const formatNode = tree ? findFile(tree.root, joinPath(folder, SCHEMA_FILE)) : undefined;
        let format: { name: string; boardBy: string | null } | null = null;
        if (formatNode?.kind === 'file') {
          format = { name: SCHEMA_FILE, boardBy: null };
          try {
            const content = await queryClient.query({
              queryKey: queryKeys.blob(ref, formatNode.sha),
              queryFn: () => getFile(github, ref, formatNode.path, formatNode.sha),
              staleTime: Infinity,
            });
            const read = content.kind === 'text' ? parseSchema(content.text) : null;
            if (read?.status === 'ok') {
              format.boardBy =
                read.schema.fields.find((f) => f.type === 'text' && f.options.length > 0)?.key ??
                null;
            }
          } catch {
            // Without reading the format the view still works; it just starts with a table.
          }
        }
        const file = starterView(format, {
          table: t('views.defaultTable'),
          board: t('views.defaultBoard'),
        });
        await apiCreateDocument(github, ref, {
          path,
          branch,
          text: stringifyView(file),
          message: t('commits.createView', { path }),
        });
        await waitForPath(path);
        return path;
      },

      async remove(path) {
        const tree = queryClient.getQueryData<RepoTree>(treeKey);
        // With a truncated listing some files inside a folder would be left behind.
        if (tree?.truncated) throw new RenameError('truncated');
        const entries = tree ? buildDeleteEntries(tree.root, path, FOLDER_KEEP_FILE) : [];
        const gone = entries.filter((e) => e.sha === null).map((e) => e.path);
        if (gone.length === 0) throw new RenameError('missing');
        await commitTreeChanges(github, ref, {
          branch,
          entries,
          message: t('commits.delete', { path }),
        });
        await Promise.all(
          gone.map(async (p) => {
            const loc = { ...ref, branch, path: p };
            await drafts.discard(loc);
            await pendingComments.clear(loc);
          }),
        );
        void queryClient.invalidateQueries({ queryKey: queryKeys.drafts(ref, branch) });
        void queryClient.invalidateQueries({ queryKey: ['pending-comments', owner, name] });
        await waitForPath(path, false);
      },

      rename(path, newName) {
        const target = joinPath(dirname(path), newName);
        return relocate(path, target, t('commits.rename', { from: path, to: target }));
      },

      move(path, folder) {
        const target = joinPath(folder, basename(path));
        return relocate(path, target, t('commits.move', { from: path, to: target }));
      },
      async uploadImage(file, documentPath) {
        if (!IMAGE_TYPES.includes(file.type)) throw new UploadError('type');
        if (file.size > MAX_IMAGE_BYTES) throw new UploadError('size');
        const path = joinPath(dirname(documentPath), ASSET_FOLDER, assetFileName(file.name));
        const bytes = new Uint8Array(await file.arrayBuffer());
        const saved = await uploadAsset(github, ref, {
          path,
          branch,
          bytes,
          message: t('commits.uploadImage', { path }),
        });
        uploaded.current.set(path, saved.fileSha);
        queryClient.setQueryData<FileContent>(queryKeys.blob(ref, saved.fileSha), {
          kind: 'binary',
          path,
          sha: saved.fileSha,
          size: bytes.length,
          base64: bytesToBase64(bytes),
        });
        void refreshTree();
        track('image_uploaded', { mime_type: file.type, size_bytes: file.size });
        const alt = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ');
        return { src: relativeFromDocument(documentPath, path), alt };
      },

      async resolveImage(documentPath, src) {
        const path = resolveFromDocument(documentPath, src);
        const tree = queryClient.getQueryData<RepoTree>(treeKey);
        const node = tree ? findFile(tree.root, path) : undefined;
        const sha = uploaded.current.get(path) ?? (node?.kind === 'file' ? node.sha : undefined);
        if (!sha) return null;
        const content = await queryClient.query({
          queryKey: queryKeys.blob(ref, sha),
          queryFn: () => getFile(github, ref, path, sha),
          staleTime: Infinity,
        });
        if (content.kind !== 'binary' || !content.base64) return null;
        return `data:${mimeForImage(path)};base64,${content.base64}`;
      },
    };
  }, [github, drafts, pendingComments, queryClient, t, owner, name, branch]);
}
