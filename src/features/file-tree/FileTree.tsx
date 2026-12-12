import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { isEditable } from '../../core/files.ts';
import { FOLDER_KEEP_FILE } from '../../core/github/api.ts';
import type { TreeNode } from '../../core/github/types.ts';

interface FileTreeProps {
  nodes: TreeNode[];
  /** The document shown in the editor. */
  currentPath: string | undefined;
  /**
   * The item in focus: the last folder or file the person clicked or opened. New documents and
   * folders are created relative to it. Revealed (parents expanded) when it changes.
   */
  focusedPath: string | undefined;
  onFocusItem: (path: string) => void;
  /** Paths with unsaved changes on this device. */
  changed: ReadonlySet<string>;
  hrefFor: (path: string) => string;
  onNavigate?: () => void;
}

function ancestorsOf(path: string | undefined): string[] {
  if (!path) return [];
  const parts = path.split('/');
  return parts.slice(1).map((_, i) => parts.slice(0, i + 1).join('/'));
}

function hasChangedInside(dir: string, changed: ReadonlySet<string>): boolean {
  for (const path of changed) if (path.startsWith(`${dir}/`)) return true;
  return false;
}

export function FileTree(props: FileTreeProps) {
  const { nodes, currentPath, focusedPath, onFocusItem, changed, hrefFor, onNavigate } = props;
  const { t } = useTranslation();
  const [open, setOpen] = useState(() => new Set(ancestorsOf(focusedPath)));
  const [shownPath, setShownPath] = useState(focusedPath);

  // When another item comes into focus, reveal it (React's "adjust state on prop change").
  if (focusedPath !== shownPath) {
    setShownPath(focusedPath);
    const missing = ancestorsOf(focusedPath).filter((p) => !open.has(p));
    if (missing.length > 0) setOpen(new Set([...open, ...missing]));
  }

  const focusRing = (path: string) =>
    path === focusedPath ? 'bg-paper shadow-[inset_0_0_0_1px_var(--lapis)]' : '';
  const focusNote = (path: string) =>
    path === focusedPath ? <span className="sr-only">{t('tree.focused')}</span> : null;

  const toggle = (path: string) => {
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  const render = (list: TreeNode[], depth: number) => (
    <ul className="space-y-px">
      {list.map((node) => {
        const indent = { paddingLeft: `${0.75 + depth * 0.875}rem` };
        if (node.kind === 'dir') {
          const expanded = open.has(node.path);
          const dirty = hasChangedInside(node.path, changed);
          const focused = node.path === focusedPath;
          return (
            <li key={node.path}>
              <button
                type="button"
                aria-expanded={expanded}
                onClick={() => {
                  toggle(node.path);
                  onFocusItem(node.path);
                }}
                style={indent}
                className={[
                  'flex w-full items-center gap-1.5 rounded-sm py-1 pr-2 text-left hover:bg-paper hover:text-ink',
                  focused ? 'text-ink' : 'text-ink-muted',
                  focusRing(node.path),
                ].join(' ')}
              >
                <span aria-hidden="true" className="w-3 font-mono text-meta text-ink-faint">
                  {expanded ? '−' : '+'}
                </span>
                <span className="flex-1 truncate">{node.name}</span>
                {focusNote(node.path)}
                {dirty && !expanded && (
                  <span
                    role="img"
                    aria-label={t('tree.containsUnsaved')}
                    className="size-1.5 shrink-0 rounded-full bg-rubric/50"
                  />
                )}
              </button>
              {expanded && render(node.children, depth + 1)}
            </li>
          );
        }
        if (node.name === FOLDER_KEEP_FILE) return null;
        const editable = isEditable(node.path);
        const current = node.path === currentPath;
        const dirty = changed.has(node.path);
        return (
          <li key={node.path}>
            <Link
              to={hrefFor(node.path)}
              onClick={() => {
                onFocusItem(node.path);
                onNavigate?.();
              }}
              aria-current={current ? 'page' : undefined}
              title={editable ? undefined : t('tree.readOnly')}
              style={indent}
              className={[
                'flex items-center gap-1.5 rounded-sm border-l-2 py-1 pr-2',
                // Red rule: the document open in the editor. Focus adds the lapis frame.
                current ? 'border-rubric' : 'border-transparent hover:bg-paper hover:text-ink',
                editable ? 'text-ink' : 'text-ink-faint',
                focusRing(node.path),
              ].join(' ')}
            >
              <span aria-hidden="true" className="w-3" />
              <span className={`flex-1 truncate ${editable ? 'font-medium' : ''}`}>
                {node.name}
              </span>
              {focusNote(node.path)}
              {dirty && (
                <span
                  role="img"
                  aria-label={t('tree.unsaved')}
                  title={t('tree.unsaved')}
                  className="size-1.5 shrink-0 rounded-full bg-rubric"
                />
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );

  return render(nodes, 0);
}
