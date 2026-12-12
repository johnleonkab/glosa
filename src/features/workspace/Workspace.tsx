import { useEffect, useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { useDraftPaths, useRepo, useRepoTree } from '../../app/queries';
import { isEditable } from '../../core/files.ts';
import { findFile } from '../../core/github/tree.ts';
import type { TreeNode } from '../../core/github/types.ts';
import { dirname } from '../../core/paths.ts';
import { useOpenTabs, useTabsStore } from '../../state/tabs';
import { useUiStore } from '../../state/ui';
import { Button } from '../../ui/Button';
import { Loading } from '../../ui/Loading';
import { MenuButton } from '../../ui/MenuButton';
import { Notice } from '../../ui/Notice';
import { EditorPane } from '../editor/EditorPane';
import { FileTree } from '../file-tree/FileTree';
import { AppHeader } from './AppHeader';
import { CreateDialog, type CreateKind } from './CreateDialog';
import { EmptyState } from './EmptyState';
import { SidebarResizer } from './SidebarResizer';
import { TabBar } from './TabBar';
import { WorkspaceContext, useWorkspaceActions } from './workspace-context';

const NO_CHANGES: ReadonlySet<string> = new Set();

function listFolders(nodes: TreeNode[], out: string[] = ['']): string[] {
  for (const node of nodes) {
    if (node.kind === 'dir') {
      out.push(node.path);
      listFolders(node.children, out);
    }
  }
  return out;
}

/** A stable, valid id for a tab panel. */
const panelId = (path: string) => `panel-${encodeURIComponent(path).replace(/%/g, '_')}`;

/** Route: /:owner/:repo/<file path>?ref=<branch>. Without ref, the default branch is used. */
export function Workspace() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { owner = '', repo = '', '*': filePath = '' } = useParams();
  const [params] = useSearchParams();
  const ref = { owner, repo };

  const repoInfo = useRepo(ref);
  const branch = params.get('ref') ?? repoInfo.data?.defaultBranch;
  const tree = useRepoTree(ref, branch);
  const changed = useDraftPaths(ref, branch).data ?? NO_CHANGES;

  const sidebarOpen = useUiStore((s) => s.sidebarOpen);
  const setSidebarOpen = useUiStore((s) => s.setSidebarOpen);
  const sidebarWidth = useUiStore((s) => s.sidebarWidth);

  const workspaceKey = `${owner}/${repo}@${branch ?? ''}`;
  const tabs = useOpenTabs(workspaceKey);
  const openTab = useTabsStore((s) => s.open);
  const closeTab = useTabsStore((s) => s.close);
  const pruneTabs = useTabsStore((s) => s.prune);

  const [creating, setCreating] = useState<CreateKind | null>(null);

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

  return (
    <WorkspaceContext value={actions}>
      <div className="flex h-full flex-col bg-paper">
        <AppHeader>
          <Button
            variant="quiet"
            className="md:hidden"
            aria-expanded={sidebarOpen}
            aria-controls="file-sidebar"
            onClick={() => {
              setSidebarOpen(!sidebarOpen);
            }}
          >
            {t('tree.label')}
          </Button>
          <nav
            aria-label="breadcrumb"
            className="min-w-0 truncate font-mono text-meta text-ink-muted"
          >
            <span className="text-ink-faint">{owner} / </span>
            <span className="text-ink">{repo}</span>
            {filePath && <span className="hidden text-ink-faint sm:inline"> / {filePath}</span>}
          </nav>
          {branch && (
            <span className="hidden shrink-0 rounded-sm border border-rule px-1.5 py-0.5 font-mono text-meta text-ink-muted lg:inline">
              {isDefault ? t('workspace.published') : t('workspace.draftBadge', { name: branch })}
            </span>
          )}
        </AppHeader>

        <div className="relative flex min-h-0 flex-1">
          <aside
            id="file-sidebar"
            aria-label={t('tree.label')}
            style={{ '--sidebar-width': `${sidebarWidth}px` } as CSSProperties}
            className={[
              'w-72 shrink-0 flex-col overflow-hidden bg-paper-sunken text-ui md:w-[var(--sidebar-width)]',
              'absolute inset-y-0 left-0 z-10 border-r border-rule md:static md:flex md:border-r-0',
              sidebarOpen ? 'flex' : 'hidden',
            ].join(' ')}
          >
            <div className="flex h-9 shrink-0 items-center gap-1 border-b border-rule pl-3 pr-1.5">
              <h2 className="flex-1 font-mono text-meta uppercase tracking-wide text-ink-faint">
                {t('tree.label')}
              </h2>
              <MenuButton
                label={t('create.menu')}
                disabled={!root}
                items={[
                  {
                    id: 'document',
                    label: t('create.newDocument'),
                    onSelect: () => {
                      setCreating('document');
                    },
                  },
                  {
                    id: 'folder',
                    label: t('create.newFolder'),
                    onSelect: () => {
                      setCreating('folder');
                    },
                  },
                ]}
                className="grid size-7 place-items-center rounded-sm text-lede leading-none text-ink-muted hover:bg-paper hover:text-ink disabled:opacity-40 aria-expanded:bg-paper aria-expanded:text-ink"
              >
                +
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
                  changed={changed}
                  hrefFor={hrefFor}
                  onNavigate={() => {
                    setSidebarOpen(false);
                  }}
                />
              )}
            </div>
          </aside>

          <SidebarResizer controls="file-sidebar" />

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
                        setCreating('document');
                      }}
                      onNewFolder={() => {
                        setCreating('folder');
                      }}
                    />
                  )}
                </div>
              )}
            </div>
          </main>
        </div>

        <CreateDialog
          kind={creating}
          folders={root ? listFolders(root) : ['']}
          defaultFolder={focusedFolder}
          exists={exists}
          onCancel={() => {
            setCreating(null);
          }}
          onCreate={async (kind, folder, name) => {
            if (kind === 'document') {
              const path = await actions.createDocument(folder, name);
              setCreating(null);
              void navigate(hrefFor(path));
            } else {
              const path = await actions.createFolder(folder, name);
              setCreating(null);
              // A new folder comes into focus, so the next item is created inside it.
              setFocused(path);
            }
          }}
        />
      </div>
    </WorkspaceContext>
  );
}
