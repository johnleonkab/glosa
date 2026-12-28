import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { track } from '../../platform/web/analytics';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import {
  useDraftList,
  useDraftPaths,
  useRecapAvailable,
  useRepo,
  useRepoTree,
} from '../../app/queries';
import { useWatchBranch } from './useWatchBranch';
import { isEditable } from '../../core/files.ts';
import { filesUnder, findFile } from '../../core/github/tree.ts';
import { FOLDER_KEEP_FILE } from '../../core/github/api.ts';
import type { TreeNode } from '../../core/github/types.ts';
import type { ContextMenuItem } from '../../ui/ContextMenu';
import { basename, checkName, dirname, joinPath, withMarkdownExtension } from '../../core/paths.ts';
import { useOpenTabs, useTabsStore, workspaceKeyOf } from '../../state/tabs';
import { useUiStore } from '../../state/ui';
import {
  ChevronIcon,
  CommentIcon,
  DocumentIcon,
  DraftsIcon,
  FolderIcon,
  HistoryIcon,
  PencilIcon,
  PlusIcon,
  PropertiesIcon,
  RecapIcon,
  SaveIcon,
  SidebarIcon,
  TableIcon,
  TrashIcon,
} from '../../ui/icons';
import { useMediaQuery } from '../../ui/useMediaQuery';
import { FileTypeBadge } from '../../ui/FileTypeBadge';
import { usePaletteStore, type PaletteItem } from '../../state/palette';
import { allFiles } from '../properties/folder';
import {
  ariaShortcut,
  matchesShortcut,
  pressShortcut,
  SHORTCUTS,
  shortcutLabel,
} from '../../ui/shortcuts';
import { Loading } from '../../ui/Loading';
import { MenuButton } from '../../ui/MenuButton';
import { Notice } from '../../ui/Notice';
import { FormDialog } from '../../ui/FormDialog';
import { NAMED_FORMAT_SUFFIX, SCHEMA_FILE } from '../../core/markdown/schema.ts';
import { displayFileName, isViewFile, VIEW_SUFFIX } from '../../core/views/view.ts';
import { ActivityMenu } from '../activity/ActivityMenu';
import { useDraftActivity } from '../activity/useDraftActivity';
import { DraftsDialog } from '../drafts/DraftsDialog';
import { useDraftName } from '../drafts/labels';
import { ReviewDialog } from '../drafts/ReviewDialog';
import { EditorPane } from '../editor/EditorPane';
import { RecapMenu } from '../recap/RecapMenu';
import { FileTree, type PendingCreate } from '../file-tree/FileTree';
import { AppHeader } from './AppHeader';
import { EmptyState } from './EmptyState';
import { SidebarResizer } from './SidebarResizer';
import { TabBar } from './TabBar';
import {
  RenameError,
  WorkspaceContext,
  isAlreadyExists,
  useWorkspaceActions,
} from './workspace-context';

const NO_CHANGES: ReadonlySet<string> = new Set();

/** A stable, valid id for a tab panel. */
const panelId = (path: string) => `panel-${encodeURIComponent(path).replace(/%/g, '_')}`;

/** Route: /:owner/:repo/<file path>?ref=<branch>. Without ref, the default branch is used. */
export function Workspace() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { owner = '', repo = '', '*': filePath = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const ref = { owner, repo };

  const repoInfo = useRepo(ref);
  const branch = params.get('ref') ?? repoInfo.data?.defaultBranch;
  const tree = useRepoTree(ref, branch);
  useWatchBranch(ref, branch);
  const changed = useDraftPaths(ref, branch).data ?? NO_CHANGES;

  const sidebarOpen = useUiStore((s) => s.sidebarOpen);
  const setSidebarOpen = useUiStore((s) => s.setSidebarOpen);
  const sidebarWidth = useUiStore((s) => s.sidebarWidth);
  const sidebarCollapsed = useUiStore((s) => s.sidebarCollapsed);
  const setSidebarCollapsed = useUiStore((s) => s.setSidebarCollapsed);
  // Wide screens keep the file list as a column that can be collapsed; narrow ones show it
  // over the document only when asked (Tailwind's `md`).
  const wide = useMediaQuery('(min-width: 48rem)');
  const filesShown = wide ? !sidebarCollapsed : sidebarOpen;
  const sidebarRef = useRef<HTMLElement>(null);
  const filesButtonRef = useRef<HTMLButtonElement>(null);
  const setFilesShown = (shown: boolean) => {
    // Focus inside a list that is about to hide goes back to the button that shows it again.
    if (!shown && sidebarRef.current?.contains(document.activeElement)) {
      filesButtonRef.current?.focus();
    }
    if (wide) setSidebarCollapsed(!shown);
    else setSidebarOpen(shown);
  };

  const workspaceKey = workspaceKeyOf(ref, branch ?? '');
  const tabs = useOpenTabs(workspaceKey);
  const openTab = useTabsStore((s) => s.open);
  const closeTab = useTabsStore((s) => s.close);
  const renameTab = useTabsStore((s) => s.rename);
  const reorderTab = useTabsStore((s) => s.reorder);
  const pruneTabs = useTabsStore((s) => s.prune);

  const [pendingCreate, setPendingCreate] = useState<PendingCreate | null>(null);
  const [renamingPath, setRenamingPath] = useState<string | null>(null);

  // The item in focus in the file tree: the last folder clicked or file opened.
  // Opening a document (from the tree, a tab or a link) puts it in focus.
  const [focused, setFocused] = useState<string | undefined>(filePath || undefined);
  const [focusSource, setFocusSource] = useState(filePath);
  if (filePath !== focusSource) {
    setFocusSource(filePath);
    if (filePath) setFocused(filePath);
  }

  const query = params.get('ref') ? `?ref=${encodeURIComponent(params.get('ref') ?? '')}` : '';
  const hrefFor = (path: string) =>
    `/${owner}/${repo}/${path.split('/').map(encodeURIComponent).join('/')}${query}`;

  const root = tree.data?.root;
  const activeNode = root && filePath ? findFile(root, filePath) : undefined;
  const isDefault = branch !== undefined && branch === repoInfo.data?.defaultBranch;

  // Opening a document (from the tree, a link or the address bar) adds a tab for it.
  useEffect(() => {
    if (branch && activeNode?.kind === 'file') openTab(workspaceKey, activeNode.path);
  }, [branch, activeNode, openTab, workspaceKey]);

  // Tabs for files that no longer exist are dropped.
  useEffect(() => {
    if (root) {
      pruneTabs(workspaceKey, (path) => findFile(root, path)?.kind === 'file');
    }
  }, [root, pruneTabs, workspaceKey]);

  const actions = useWorkspaceActions(ref, branch ?? '');

  const defaultBranch = repoInfo.data?.defaultBranch;
  const draftName = useDraftName(defaultBranch);
  const [draftsOpen, setDraftsOpen] = useState(false);
  const [recapOpen, setRecapOpen] = useState(false);
  const recapAvailable = useRecapAvailable();
  const activity = useDraftActivity(ref, branch, defaultBranch);
  /** Folder whose properties format is about to be created. */
  const [formatFolder, setFormatFolder] = useState<string | null>(null);
  const [formatError, setFormatError] = useState(false);
  /** An item dropped on another folder, waiting for confirmation. */
  const [moving, setMoving] = useState<{
    node: TreeNode;
    folder: string;
    count: number;
    unsaved: boolean;
  } | null>(null);
  /** Folder where a view is about to be created. */
  const [viewFolder, setViewFolder] = useState<string | null>(null);
  const [viewError, setViewError] = useState(false);
  const [deleting, setDeleting] = useState<{
    node: TreeNode;
    /** Files inside a folder. */
    count: number;
    /** Unsaved changes on this device go with it. */
    unsaved: boolean;
  } | null>(null);
  const [treeError, setTreeError] = useState<string | null>(null);
  const reviewSource = params.get('review');
  const reviewTarget = params.get('into') ?? branch;

  /** Opens a draft, keeping the open document when that draft has it too. */
  const openDraft = (name: string) => {
    setDraftsOpen(false);
    const suffix = name === defaultBranch ? '' : `?ref=${encodeURIComponent(name)}`;
    const path = filePath ? `/${filePath.split('/').map(encodeURIComponent).join('/')}` : '';
    void navigate(`/${owner}/${repo}${path}${suffix}`);
  };

  const review = (source: string | null, target?: string) => {
    const next = new URLSearchParams(params);
    if (source) next.set('review', source);
    else next.delete('review');
    if (source && target && target !== branch) next.set('into', target);
    else next.delete('into');
    setParams(next);
  };

  const close = (path: string) => {
    if (path === filePath) {
      const index = tabs.indexOf(path);
      const next = tabs[index + 1] ?? tabs[index - 1];
      void navigate(next ? hrefFor(next) : `/${owner}/${repo}${query}`);
    }
    closeTab(workspaceKey, path);
  };

  // New items go into the focused folder, or next to the focused file.
  const focusedNode = root && focused ? findFile(root, focused) : undefined;
  const focusedFolder =
    focusedNode?.kind === 'dir'
      ? focusedNode.path
      : focusedNode?.kind === 'file'
        ? dirname(focusedNode.path)
        : '';

  const exists = (path: string) => (root ? findFile(root, path) !== undefined : false);

  /** Starts naming a new item in place, inside the focused folder (or the focused file's). */
  const startCreate = (kind: PendingCreate['kind'], parent = focusedFolder) => {
    setRenamingPath(null);
    setPendingCreate({ kind, parent });
    setSidebarOpen(true);
    setSidebarCollapsed(false);
  };

  const nameProblem = (name: string): string | null => {
    const problem = checkName(name);
    return problem ? t(`create.problem.${problem}`) : null;
  };

  const submitCreate = async (name: string): Promise<string | null> => {
    if (!pendingCreate) return null;
    const { kind, parent } = pendingCreate;
    const problem = nameProblem(name);
    if (problem) return problem;
    const fileName = kind === 'document' ? withMarkdownExtension(name) : name.trim();
    if (exists(joinPath(parent, fileName))) return t('create.exists');
    try {
      if (kind === 'document') {
        const path = await actions.createDocument(parent, name);
        track('document_created', { in_subfolder: parent !== '' });
        setPendingCreate(null);
        void navigate(hrefFor(path));
      } else {
        const path = await actions.createFolder(parent, name);
        track('folder_created', { in_subfolder: parent !== '' });
        setPendingCreate(null);
        // A new folder comes into focus, so the next item is created inside it.
        setFocused(path);
      }
      return null;
    } catch (error) {
      return isAlreadyExists(error) ? t('create.exists') : t('create.error');
    }
  };

  const submitRename = async (path: string, name: string): Promise<string | null> => {
    const problem = nameProblem(name);
    if (problem) return problem;
    const node = root ? findFile(root, path) : undefined;
    // Markdown documents stay Markdown: "plan" becomes "plan.md".
    // Views keep their ending too: "Roadmap" becomes "Roadmap.view.glosa.yaml".
    const newName =
      node?.kind === 'file' && isEditable(path)
        ? withMarkdownExtension(name)
        : node?.kind === 'file' && isViewFile(path) && !name.trim().endsWith(VIEW_SUFFIX)
          ? `${name.trim()}${VIEW_SUFFIX}`
          : name.trim();
    if (newName === basename(path)) {
      setRenamingPath(null);
      return null;
    }
    if (exists(joinPath(dirname(path), newName))) return t('create.exists');
    try {
      const target = await actions.rename(path, newName);
      track('item_renamed', { item_kind: node?.kind ?? 'file' });
      const moved = (p: string) =>
        p === path || p.startsWith(`${path}/`) ? target + p.slice(path.length) : p;
      renameTab(workspaceKey, path, target);
      setFocused((f) => (f ? moved(f) : f));
      setRenamingPath(null);
      if (filePath && moved(filePath) !== filePath) void navigate(hrefFor(moved(filePath)));
      return null;
    } catch (error) {
      if (error instanceof RenameError && error.reason === 'truncated')
        return t('rename.truncated');
      return t('rename.error');
    }
  };

  /** Asks before moving: from where to where, and what goes with it. */
  const requestMove = (node: TreeNode, folder: string) => {
    setTreeError(null);
    const target = joinPath(folder, node.name);
    const where = folder || t('format.root');
    if (exists(target)) {
      setTreeError(t('move.exists', { to: where }));
      return;
    }
    const inside = node.kind === 'dir' && root ? filesUnder(root, node.path) : [];
    const unsaved =
      node.kind === 'file'
        ? changed.has(node.path)
        : [...changed].some((p) => p.startsWith(`${node.path}/`));
    setMoving({
      node,
      folder,
      count: inside.filter((f) => isEditable(f.path)).length,
      unsaved,
    });
  };

  const confirmMove = () => {
    if (!moving) return;
    const { node, folder } = moving;
    setMoving(null);
    actions.move(node.path, folder).then(
      (target) => {
        track('item_moved', { item_kind: node.kind });
        const path = node.path;
        const moved = (p: string) =>
          p === path || p.startsWith(`${path}/`) ? target + p.slice(path.length) : p;
        renameTab(workspaceKey, path, target);
        setFocused((f) => (f ? moved(f) : f));
        if (filePath && moved(filePath) !== filePath) void navigate(hrefFor(moved(filePath)));
      },
      (error: unknown) => {
        setTreeError(
          error instanceof RenameError && error.reason === 'truncated'
            ? t('rename.truncated')
            : t('move.error'),
        );
      },
    );
  };

  /** Asks before deleting: what goes, and whether unsaved changes go with it. */
  const requestDelete = (node: TreeNode) => {
    const inside = node.kind === 'dir' && root ? filesUnder(root, node.path) : [];
    const visible = inside.filter((f) => basename(f.path) !== FOLDER_KEEP_FILE);
    const unsaved =
      node.kind === 'file'
        ? changed.has(node.path)
        : [...changed].some((p) => p.startsWith(`${node.path}/`));
    setTreeError(null);
    setDeleting({ node, count: visible.length, unsaved });
  };

  const confirmDelete = () => {
    if (!deleting) return;
    const { node } = deleting;
    setDeleting(null);
    actions.remove(node.path).then(
      () => {
        track('item_deleted', { item_kind: node.kind });
        if (filePath === node.path || filePath.startsWith(`${node.path}/`)) {
          void navigate(`/${owner}/${repo}${query}`);
        }
        setFocused((f) => (f === node.path || f?.startsWith(`${node.path}/`) ? undefined : f));
      },
      (error: unknown) => {
        setTreeError(
          error instanceof RenameError && error.reason === 'truncated'
            ? t('delete.truncated')
            : t('delete.error'),
        );
      },
    );
  };

  const menuFor = (node: TreeNode): ContextMenuItem[] => {
    const common: ContextMenuItem[] = [
      {
        id: 'rename',
        label: t('tree.rename'),
        icon: <PencilIcon />,
        separated: true,
        onSelect: () => {
          setPendingCreate(null);
          setRenamingPath(node.path);
        },
      },
      {
        id: 'delete',
        label: t('delete.action'),
        icon: <TrashIcon />,
        danger: true,
        onSelect: () => {
          requestDelete(node);
        },
      },
    ];
    if (node.kind === 'file') {
      return [
        {
          id: 'open',
          label: t('tree.open'),
          icon: <DocumentIcon />,
          onSelect: () => void navigate(hrefFor(node.path)),
        },
        ...common,
      ];
    }
    return [
      {
        id: 'document',
        label: t('create.newDocument'),
        icon: <DocumentIcon />,
        shortcut: SHORTCUTS.newDocument,
        onSelect: () => {
          startCreate('document', node.path);
        },
      },
      {
        id: 'folder',
        label: t('create.newFolder'),
        icon: <FolderIcon />,
        onSelect: () => {
          startCreate('folder', node.path);
        },
      },
      {
        id: 'format',
        label: t('create.newFormat'),
        icon: <PropertiesIcon />,
        onSelect: () => {
          setFormatError(false);
          setFormatFolder(node.path);
        },
      },
      {
        id: 'view',
        label: t('create.newView'),
        icon: <TableIcon />,
        onSelect: () => {
          setViewError(false);
          setViewFolder(node.path);
        },
      },
      ...common,
    ];
  };

  // Quick open (⌘P): this space's documents, its drafts, and what can be done here.
  const allDrafts = useDraftList(ref).data;
  const setPaletteSource = usePaletteStore((s) => s.setSource);
  const setPanel = useTabsStore((s) => s.setPanel);
  useEffect(() => {
    if (!root || !branch) return;
    const badge = (path: string) => <FileTypeBadge name={basename(path)} />;
    const fileItem =
      (group: 'recent' | 'files') =>
      (path: string): PaletteItem => ({
        id: `${group}:${path}`,
        group,
        label: displayFileName(path),
        ...(dirname(path) ? { detail: dirname(path) } : {}),
        path,
        icon: badge(path),
        onSelect: () => void navigate(hrefFor(path)),
      });
    const files = allFiles(root)
      .map((f) => f.path)
      .filter((p) => basename(p) !== FOLDER_KEEP_FILE);
    const active = activeNode?.kind === 'file' ? activeNode.path : null;
    const items: PaletteItem[] = [
      ...tabs.map(fileItem('recent')),
      ...files.map(fileItem('files')),
      ...(allDrafts ?? [])
        .filter((d) => d.name !== branch)
        .map((d): PaletteItem => ({
          id: `draft:${d.name}`,
          group: 'drafts',
          label: draftName(d.name),
          icon: <DraftsIcon />,
          keywords: d.name,
          onSelect: () => {
            openDraft(d.name);
          },
        })),
      {
        id: 'ws:new-document',
        group: 'actions',
        label: t('create.newDocument'),
        icon: <DocumentIcon />,
        shortcut: SHORTCUTS.newDocument,
        onSelect: () => {
          startCreate('document');
        },
      },
      {
        id: 'ws:new-folder',
        group: 'actions',
        label: t('palette.action.newFolder'),
        icon: <FolderIcon />,
        onSelect: () => {
          startCreate('folder');
        },
      },
      {
        id: 'ws:new-format',
        group: 'actions',
        label: t('create.newFormat'),
        icon: <PropertiesIcon />,
        onSelect: () => {
          setFormatError(false);
          setFormatFolder(focusedFolder);
        },
      },
      {
        id: 'ws:files',
        group: 'actions',
        label: filesShown ? t('tree.hide') : t('tree.show'),
        icon: <SidebarIcon />,
        shortcut: SHORTCUTS.toggleFiles,
        keywords: t('palette.keywords.files'),
        onSelect: () => {
          setFilesShown(!filesShown);
        },
      },
      {
        id: 'ws:new-view',
        group: 'actions',
        label: t('create.newView'),
        icon: <TableIcon />,
        onSelect: () => {
          setViewError(false);
          setViewFolder(focusedFolder);
        },
      },
      {
        id: 'ws:drafts',
        group: 'actions',
        label: t('drafts.title'),
        icon: <DraftsIcon />,
        shortcut: SHORTCUTS.drafts,
        keywords: t('palette.keywords.drafts'),
        onSelect: () => {
          setDraftsOpen(true);
        },
      },
      ...(recapAvailable
        ? [
            {
              id: 'ws:recap',
              group: 'actions' as const,
              label: t('recap.title'),
              icon: <RecapIcon />,
              keywords: t('palette.keywords.recap'),
              onSelect: () => {
                setRecapOpen(true);
              },
            },
          ]
        : []),
      ...(active
        ? [
            {
              id: 'doc:save',
              group: 'actions' as const,
              label: t('editor.saveVersion'),
              icon: <SaveIcon />,
              shortcut: SHORTCUTS.saveVersion,
              keywords: t('palette.keywords.save'),
              onSelect: () => {
                pressShortcut(SHORTCUTS.saveVersion);
              },
            },
            {
              id: 'doc:comments',
              group: 'actions' as const,
              label: t('palette.action.comments'),
              icon: <CommentIcon />,
              onSelect: () => {
                setPanel(workspaceKey, active, { side: 'comments' });
              },
            },
            {
              id: 'doc:history',
              group: 'actions' as const,
              label: t('palette.action.history'),
              icon: <HistoryIcon />,
              onSelect: () => {
                setPanel(workspaceKey, active, { side: 'history' });
              },
            },
          ]
        : []),
    ];
    setPaletteSource('workspace', items);
  });
  useEffect(
    () => () => {
      setPaletteSource('workspace', null);
    },
    [setPaletteSource],
  );

  // ⇧⌘D: the drafts list. ⌥⌘N: a new document in the folder in focus. ⌘\\: the file list.
  const shortcutsRef = useRef<{
    openDrafts: () => void;
    newDocument: () => void;
    toggleFiles: () => void;
  } | null>(null);
  // The handlers change every render; the listener reads the latest through the ref.
  useEffect(() => {
    shortcutsRef.current = {
      openDrafts: () => {
        setDraftsOpen(true);
      },
      newDocument: () => {
        if (root) startCreate('document');
      },
      toggleFiles: () => {
        setFilesShown(!filesShown);
      },
    };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector('dialog[open]')) return;
      if (matchesShortcut(e, SHORTCUTS.drafts)) {
        e.preventDefault();
        shortcutsRef.current?.openDrafts();
      } else if (matchesShortcut(e, SHORTCUTS.newDocument)) {
        e.preventDefault();
        shortcutsRef.current?.newDocument();
      } else if (matchesShortcut(e, SHORTCUTS.toggleFiles)) {
        e.preventDefault();
        shortcutsRef.current?.toggleFiles();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  return (
    <WorkspaceContext value={actions}>
      <div className="flex h-full flex-col bg-paper">
        <AppHeader>
          <button
            ref={filesButtonRef}
            type="button"
            aria-label={t('tree.label')}
            aria-expanded={filesShown}
            aria-controls="file-sidebar"
            aria-keyshortcuts={ariaShortcut(SHORTCUTS.toggleFiles)}
            title={`${filesShown ? t('tree.hide') : t('tree.show')} (${shortcutLabel(SHORTCUTS.toggleFiles)})`}
            onClick={() => {
              setFilesShown(!filesShown);
            }}
            className="grid size-8 shrink-0 place-items-center rounded-sm text-ink-muted transition-colors duration-100 hover:bg-paper-sunken hover:text-ink aria-expanded:text-ink"
          >
            <SidebarIcon />
          </button>
          <nav aria-label="breadcrumb" className="min-w-0 truncate text-meta text-ink-muted">
            <span className="text-ink-faint">{owner} / </span>
            <span className="text-ink">{repo}</span>
            {filePath && <span className="hidden text-ink-faint sm:inline"> / {filePath}</span>}
          </nav>
          {branch && (
            <button
              type="button"
              aria-haspopup="dialog"
              aria-label={t('drafts.switch', { name: draftName(branch) })}
              aria-keyshortcuts={ariaShortcut(SHORTCUTS.drafts)}
              title={`${t('drafts.title')} (${shortcutLabel(SHORTCUTS.drafts)})`}
              onClick={() => {
                setDraftsOpen(true);
              }}
              className={`flex h-7 max-w-64 shrink-0 items-center gap-1.5 rounded-sm border px-2 text-meta transition-colors duration-100 hover:bg-paper-sunken ${
                isDefault
                  ? 'border-rule text-ink-muted'
                  : 'border-transparent bg-note-wash text-ink'
              }`}
            >
              <DraftsIcon className="size-3.5 shrink-0" />
              <span className="truncate">
                {isDefault
                  ? t('workspace.published')
                  : t('workspace.draftBadge', { name: draftName(branch) })}
              </span>
              <ChevronIcon className="size-3 shrink-0 rotate-90" />
            </button>
          )}
          {branch && (
            <div className="ml-auto flex items-center gap-1">
              {defaultBranch && (
                <RecapMenu
                  key={`${owner}/${repo}`}
                  repo={ref}
                  defaultBranch={defaultBranch}
                  open={recapOpen}
                  onOpenChange={setRecapOpen}
                />
              )}
              <ActivityMenu
                items={activity.items}
                unread={activity.unread}
                arrival={activity.arrival}
                onArrivalShown={activity.clearArrival}
                nameOf={draftName}
                onSeen={activity.markRead}
                onReview={(draft) => {
                  review(draft, branch);
                }}
                onOpen={openDraft}
              />
            </div>
          )}
        </AppHeader>

        <div className="relative flex min-h-0 flex-1">
          <aside
            ref={sidebarRef}
            id="file-sidebar"
            aria-label={t('tree.label')}
            style={{ '--sidebar-width': `${sidebarWidth}px` } as CSSProperties}
            className={[
              'w-72 shrink-0 flex-col overflow-hidden bg-paper-sunken text-ui md:w-[var(--sidebar-width)]',
              'absolute inset-y-0 left-0 z-10 border-r border-rule md:static md:border-r-0',
              sidebarOpen ? 'flex' : 'hidden',
              sidebarCollapsed ? 'md:hidden' : 'md:flex',
            ].join(' ')}
          >
            <div className="flex h-9 shrink-0 items-center gap-1 border-b border-rule pl-3 pr-1.5">
              <h2 className="flex-1 text-meta font-semibold text-ink-muted">{t('tree.label')}</h2>
              <MenuButton
                label={t('create.menu')}
                disabled={!root}
                items={[
                  {
                    id: 'document',
                    label: t('create.newDocument'),
                    icon: <DocumentIcon />,
                    shortcut: SHORTCUTS.newDocument,
                    onSelect: () => {
                      startCreate('document');
                    },
                  },
                  {
                    id: 'folder',
                    label: t('create.newFolder'),
                    icon: <FolderIcon />,
                    onSelect: () => {
                      startCreate('folder');
                    },
                  },
                  {
                    id: 'format',
                    label: t('create.newFormat'),
                    icon: <PropertiesIcon />,
                    onSelect: () => {
                      setFormatError(false);
                      setFormatFolder(focusedFolder);
                    },
                  },
                  {
                    id: 'view',
                    label: t('create.newView'),
                    icon: <TableIcon />,
                    onSelect: () => {
                      setViewError(false);
                      setViewFolder(focusedFolder);
                    },
                  },
                ]}
                className="grid size-7 place-items-center rounded-sm text-ink-muted hover:bg-paper hover:text-ink disabled:opacity-40 aria-expanded:bg-paper aria-expanded:text-ink"
              >
                <PlusIcon />
              </MenuButton>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto py-2 pr-2">
              {(repoInfo.isPending || tree.isPending) && (
                <div className="px-3">
                  <Loading />
                </div>
              )}
              {(repoInfo.isError || tree.isError) && (
                <div className="px-3">
                  <Notice tone="change">{t('tree.loadError')}</Notice>
                </div>
              )}
              {treeError && (
                <div className="mb-3 px-3">
                  <Notice tone="change">{treeError}</Notice>
                </div>
              )}
              {formatError && (
                <div className="mb-3 px-3">
                  <Notice tone="change">{t('create.formatError')}</Notice>
                </div>
              )}
              {viewError && (
                <div className="mb-3 px-3">
                  <Notice tone="change">{t('create.viewError')}</Notice>
                </div>
              )}
              {tree.data?.truncated && (
                <div className="mb-3 px-3">
                  <Notice>{t('tree.truncated')}</Notice>
                </div>
              )}
              {root?.length === 0 && <p className="px-3 text-ink-faint">{t('tree.empty')}</p>}
              {root && (
                <FileTree
                  key={workspaceKey}
                  nodes={root}
                  currentPath={filePath || undefined}
                  focusedPath={focused}
                  onFocusItem={setFocused}
                  pendingCreate={pendingCreate}
                  onSubmitCreate={submitCreate}
                  onCancelCreate={() => {
                    setPendingCreate(null);
                  }}
                  renamingPath={renamingPath}
                  onStartRename={(path) => {
                    setPendingCreate(null);
                    setRenamingPath(path);
                    setFocused(path);
                  }}
                  onSubmitRename={submitRename}
                  onCancelRename={() => {
                    setRenamingPath(null);
                  }}
                  changed={changed}
                  menuFor={menuFor}
                  onRequestDelete={requestDelete}
                  onRequestMove={requestMove}
                  hrefFor={hrefFor}
                  onNavigate={() => {
                    setSidebarOpen(false);
                  }}
                />
              )}
            </div>
          </aside>

          {!sidebarCollapsed && <SidebarResizer controls="file-sidebar" />}

          <main className="flex min-w-0 flex-1 flex-col">
            <TabBar
              tabs={tabs}
              active={activeNode?.kind === 'file' ? activeNode.path : undefined}
              changed={changed}
              panelId={panelId}
              onSelect={(path) => {
                setFocused(path);
                void navigate(hrefFor(path));
              }}
              onClose={close}
              onReorder={(path, before) => {
                reorderTab(workspaceKey, path, before);
              }}
            />

            <div className="relative min-h-0 flex-1">
              {branch &&
                root &&
                tabs.map((path) => {
                  const node = findFile(root, path);
                  if (node?.kind !== 'file') return null;
                  const active = path === filePath;
                  return (
                    <div
                      key={path}
                      id={panelId(path)}
                      role="tabpanel"
                      aria-labelledby={`tab-${panelId(path)}`}
                      hidden={!active}
                      className="absolute inset-0"
                    >
                      <EditorPane
                        repo={ref}
                        branch={branch}
                        file={node}
                        editable={isEditable(node.path)}
                      />
                    </div>
                  );
                })}

              {activeNode?.kind !== 'file' && (
                <div className="absolute inset-0">
                  {filePath && !root ? (
                    <div className="p-8">
                      <Loading />
                    </div>
                  ) : filePath ? (
                    <div className="max-w-lg p-8">
                      <Notice tone="change">{t('tabs.notFound', { path: filePath })}</Notice>
                    </div>
                  ) : (
                    <EmptyState
                      repoName={repo}
                      hasFiles={(root?.length ?? 0) > 0}
                      onNewDocument={() => {
                        startCreate('document');
                      }}
                      onNewFolder={() => {
                        startCreate('folder');
                      }}
                    />
                  )}
                </div>
              )}
            </div>
          </main>
        </div>
      </div>

      <FormDialog
        open={moving !== null}
        title={t('move.title', {
          name: moving
            ? moving.node.kind === 'dir'
              ? moving.node.name
              : displayFileName(moving.node.name)
            : '',
        })}
        description={[
          moving
            ? t('move.description', {
                from: dirname(moving.node.path) || t('format.root'),
                to: moving.folder || t('format.root'),
              })
            : '',
          moving?.node.kind === 'dir' && moving.count > 0
            ? t('move.folderNote', { count: moving.count })
            : '',
          moving?.unsaved ? t('move.unsavedNote') : '',
          moving && isEditable(moving.node.path) ? t('move.linksNote') : '',
        ]
          .filter(Boolean)
          .join(' ')}
        fields={[]}
        initialValues={{}}
        confirmLabel={t('move.confirm')}
        cancelLabel={t('properties.cancel')}
        onCancel={() => {
          setMoving(null);
        }}
        onConfirm={confirmMove}
      />
      <FormDialog
        open={deleting !== null}
        danger
        title={
          deleting?.node.kind === 'dir'
            ? t('delete.folderTitle', { name: deleting.node.name })
            : t('delete.fileTitle', { name: displayFileName(deleting?.node.name ?? '') })
        }
        description={[
          deleting?.node.kind === 'dir' && deleting.count > 0
            ? t('delete.folderBody', { count: deleting.count })
            : '',
          deleting?.unsaved ? t('delete.unsaved') : '',
          t('delete.history'),
        ]
          .filter(Boolean)
          .join(' ')}
        fields={[]}
        initialValues={{}}
        confirmLabel={t('delete.action')}
        cancelLabel={t('properties.cancel')}
        onCancel={() => {
          setDeleting(null);
        }}
        onConfirm={confirmDelete}
      />
      <FormDialog
        open={formatFolder !== null}
        title={t('create.formatTitle', {
          folder: formatFolder === '' || formatFolder === null ? t('format.root') : formatFolder,
        })}
        fields={[
          {
            name: 'document',
            label: t('create.formatDocument'),
            hint: t('create.formatDocumentHint'),
          },
        ]}
        initialValues={{ document: '' }}
        confirmLabel={t('create.formatConfirm')}
        cancelLabel={t('properties.cancel')}
        onCancel={() => {
          setFormatFolder(null);
        }}
        onConfirm={(values) => {
          const folder = formatFolder ?? '';
          const stem = (values.document ?? '').trim().replace(/\.[^.]+$/, '');
          setFormatFolder(null);
          if (stem !== '' && checkName(stem) !== null) {
            setFormatError(true);
            return;
          }
          const path = joinPath(folder, stem ? `${stem}${NAMED_FORMAT_SUFFIX}` : SCHEMA_FILE);
          if (exists(path)) {
            void navigate(hrefFor(path));
            return;
          }
          actions.createFormat(folder, stem || null).then(
            (created) => {
              track('properties_format_created', { named: stem !== '' });
              void navigate(hrefFor(created));
            },
            () => {
              setFormatError(true);
            },
          );
        }}
      />
      <FormDialog
        open={viewFolder !== null}
        title={t('create.viewTitle', {
          folder: viewFolder === '' || viewFolder === null ? t('format.root') : viewFolder,
        })}
        description={t('create.viewHint')}
        fields={[{ name: 'name', label: t('create.viewName'), required: true }]}
        initialValues={{ name: '' }}
        confirmLabel={t('views.create')}
        cancelLabel={t('properties.cancel')}
        onCancel={() => {
          setViewFolder(null);
        }}
        onConfirm={(values) => {
          const folder = viewFolder ?? '';
          const name = (values.name ?? '').trim();
          setViewFolder(null);
          if (checkName(name) !== null) {
            setViewError(true);
            return;
          }
          const path = joinPath(folder, `${name}${VIEW_SUFFIX}`);
          if (exists(path)) {
            void navigate(hrefFor(path));
            return;
          }
          actions.createView(folder, name).then(
            (created) => {
              track('view_created');
              void navigate(hrefFor(created));
            },
            () => {
              setViewError(true);
            },
          );
        }}
      />
      {branch && defaultBranch && (
        <DraftsDialog
          open={draftsOpen}
          repo={ref}
          currentBranch={branch}
          defaultBranch={defaultBranch}
          onClose={() => {
            setDraftsOpen(false);
          }}
          onOpen={openDraft}
          onReview={(source, target) => {
            setDraftsOpen(false);
            review(source, target);
          }}
        />
      )}
      {branch && defaultBranch && reviewSource && reviewTarget && reviewSource !== reviewTarget && (
        <ReviewDialog
          key={`${reviewSource}>${reviewTarget}`}
          repo={ref}
          source={reviewSource}
          target={reviewTarget}
          defaultBranch={defaultBranch}
          currentBranch={branch}
          onClose={() => {
            review(null);
          }}
          onOpenDraft={openDraft}
        />
      )}
    </WorkspaceContext>
  );
}
