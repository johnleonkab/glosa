import { useTranslation } from 'react-i18next';
import { useParams, useSearchParams } from 'react-router';
import { useRepo, useRepoTree } from '../../app/queries';
import { isEditable } from '../../core/files.ts';
import { findFile } from '../../core/github/tree.ts';
import { useUiStore } from '../../state/ui';
import { Button } from '../../ui/Button';
import { Loading } from '../../ui/Loading';
import { Notice } from '../../ui/Notice';
import { EditorPane } from '../editor/EditorPane';
import { FileTree } from '../file-tree/FileTree';
import { AppHeader } from './AppHeader';

/** Route: /:owner/:repo/<file path>?ref=<branch>. Without ref, the default branch is used. */
export function Workspace() {
  const { t } = useTranslation();
  const { owner = '', repo = '', '*': filePath = '' } = useParams();
  const [params] = useSearchParams();
  const ref = { owner, repo };

  const repoInfo = useRepo(ref);
  const branch = params.get('ref') ?? repoInfo.data?.defaultBranch;
  const tree = useRepoTree(ref, branch);

  const sidebarOpen = useUiStore((s) => s.sidebarOpen);
  const setSidebarOpen = useUiStore((s) => s.setSidebarOpen);

  const query = params.get('ref') ? `?ref=${encodeURIComponent(params.get('ref') ?? '')}` : '';
  const hrefFor = (path: string) =>
    `/${owner}/${repo}/${path.split('/').map(encodeURIComponent).join('/')}${query}`;

  const node = tree.data && filePath ? findFile(tree.data.root, filePath) : undefined;
  const isDefault = branch !== undefined && branch === repoInfo.data?.defaultBranch;

  return (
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
          className={[
            'w-72 shrink-0 overflow-y-auto border-r border-rule bg-paper-sunken py-3 pr-2 text-ui',
            'absolute inset-y-0 left-0 z-10 md:static md:block',
            sidebarOpen ? 'block' : 'hidden',
          ].join(' ')}
        >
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
          {tree.data?.root.length === 0 && <p className="px-3 text-ink-faint">{t('tree.empty')}</p>}
          {tree.data && (
            <FileTree
              key={`${owner}/${repo}@${branch ?? ''}`}
              nodes={tree.data.root}
              currentPath={filePath || undefined}
              hrefFor={hrefFor}
              onNavigate={() => {
                setSidebarOpen(false);
              }}
            />
          )}
        </aside>

        <main className="min-w-0 flex-1">
          {node?.kind === 'file' && branch ? (
            <EditorPane
              key={node.path}
              repo={ref}
              branch={branch}
              file={node}
              editable={isEditable(node.path)}
            />
          ) : (
            <div className="px-6 pt-16 md:px-16">
              <p className="max-w-sm font-serif text-lede italic text-ink-faint">
                {t('editor.pickFile')}
              </p>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
