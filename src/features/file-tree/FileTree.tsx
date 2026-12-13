import { useState, type KeyboardEvent, type MouseEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { isEditable } from '../../core/files.ts';
import { FOLDER_KEEP_FILE } from '../../core/github/api.ts';
import type { TreeNode } from '../../core/github/types.ts';
import { ContextMenu, type ContextMenuItem } from '../../ui/ContextMenu';
import { FileTypeBadge } from '../../ui/FileTypeBadge';
import { ChevronIcon, FolderIcon, FolderOpenIcon } from '../../ui/icons';
import { InlineNameInput } from './InlineNameInput';

export interface PendingCreate {
  kind: 'document' | 'folder';
  /** Folder that will contain the new item ('' is the top level). */
  parent: string;
}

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

  /** A new item being named in place. */
  pendingCreate: PendingCreate | null;
  onSubmitCreate: (name: string) => Promise<string | null>;
  onCancelCreate: () => void;

  /** The item being renamed in place (double click or F2). */
  renamingPath: string | null;
  onStartRename: (path: string) => void;
  onSubmitRename: (path: string, name: string) => Promise<string | null>;
  onCancelRename: () => void;

  /** Actions for an item's context menu (right click, the menu key or Shift+F10). */
  menuFor: (node: TreeNode) => ContextMenuItem[];
  /** Delete key (or ⌘⌫) on an item. */
  onRequestDelete: (node: TreeNode) => void;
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

const indentFor = (depth: number) => ({ paddingLeft: `${0.75 + depth * 0.875}rem` });

export function FileTree(props: FileTreeProps) {
  const { nodes, currentPath, focusedPath, onFocusItem, changed, hrefFor, onNavigate } = props;
  const { pendingCreate, onSubmitCreate, onCancelCreate } = props;
  const { renamingPath, onStartRename, onSubmitRename, onCancelRename } = props;
  const { menuFor, onRequestDelete } = props;
  const [menu, setMenu] = useState<{
    node: TreeNode;
    x: number;
    y: number;
    trigger: HTMLElement;
  } | null>(null);
  const { t } = useTranslation();
  const [open, setOpen] = useState(() => new Set(ancestorsOf(focusedPath)));
  const [revealed, setRevealed] = useState<string | undefined>(focusedPath);

  // Reveal the focused item, and open the folder a new item is being created in
  // (React's "adjust state on prop change" pattern).
  const reveal = pendingCreate
    ? `${pendingCreate.parent}/` // trailing slash: also open the folder itself
    : focusedPath;
  if (reveal !== revealed) {
    setRevealed(reveal);
    const wanted = pendingCreate
      ? [...ancestorsOf(pendingCreate.parent), pendingCreate.parent].filter(Boolean)
      : ancestorsOf(focusedPath);
    const missing = wanted.filter((p) => !open.has(p));
    if (missing.length > 0) setOpen(new Set([...open, ...missing]));
  }

  /** The item in focus (last clicked or opened) is selected: a blue-pencil wash, like text. */
  const focusRing = (path: string) => (path === focusedPath ? 'bg-note-wash text-ink' : '');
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

  const openMenu = (node: TreeNode, trigger: HTMLElement, x?: number, y?: number) => {
    const rect = trigger.getBoundingClientRect();
    onFocusItem(node.path);
    setMenu({ node, trigger, x: x ?? rect.left + 24, y: y ?? rect.bottom });
  };

  const itemKeys = (node: TreeNode) => (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === 'F2') {
      e.preventDefault();
      onStartRename(node.path);
    } else if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
      e.preventDefault();
      openMenu(node, e.currentTarget);
    } else if (e.key === 'Delete' || (e.metaKey && e.key === 'Backspace')) {
      e.preventDefault();
      onRequestDelete(node);
    }
  };

  const itemMenu = (node: TreeNode) => (e: MouseEvent<HTMLElement>) => {
    e.preventDefault();
    openMenu(node, e.currentTarget, e.clientX, e.clientY);
  };

  const pendingRow = (parent: string, depth: number) =>
    pendingCreate?.parent === parent ? (
      <li key="__pending__">
        <InlineNameInput
          initial=""
          label={
            pendingCreate.kind === 'folder' ? t('tree.newFolderName') : t('tree.newDocumentName')
          }
          glyph={pendingCreate.kind === 'folder' ? <FolderIcon /> : null}
          style={indentFor(depth)}
          onSubmit={onSubmitCreate}
          onCancel={onCancelCreate}
        />
      </li>
    ) : null;

  const render = (list: TreeNode[], depth: number, parent: string) => (
    <ul className="space-y-px">
      {pendingRow(parent, depth)}
      {list.map((node) => {
        const indent = indentFor(depth);

        if (node.path === renamingPath) {
          return (
            <li key={node.path}>
              <InlineNameInput
                initial={node.name}
                label={t('tree.renameLabel', { name: node.name })}
                selectStem={node.kind === 'file'}
                glyph={node.kind === 'dir' ? <FolderIcon /> : <FileTypeBadge name={node.name} />}
                style={indent}
                onSubmit={(name) => onSubmitRename(node.path, name)}
                onCancel={onCancelRename}
              />
              {node.kind === 'dir' &&
                open.has(node.path) &&
                render(node.children, depth + 1, node.path)}
            </li>
          );
        }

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
                onDoubleClick={() => {
                  onStartRename(node.path);
                }}
                onKeyDown={itemKeys(node)}
                onContextMenu={itemMenu(node)}
                style={indent}
                className={[
                  'focus-inset flex w-full items-center gap-1 rounded-sm py-1 pr-2 text-left transition-colors duration-100 hover:bg-paper hover:text-ink',
                  focused ? 'text-ink' : 'text-ink-muted',
                  focusRing(node.path),
                ].join(' ')}
              >
                <span
                  aria-hidden="true"
                  className="flex w-3 shrink-0 justify-center text-ink-faint"
                >
                  <ChevronIcon
                    width={12}
                    height={12}
                    className={`transition-transform duration-100 ${expanded ? 'rotate-90' : ''}`}
                  />
                </span>
                <span aria-hidden="true" className="flex w-7 shrink-0 items-center text-ink-muted">
                  {expanded ? <FolderOpenIcon /> : <FolderIcon />}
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
              {expanded && render(node.children, depth + 1, node.path)}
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
              onDoubleClick={(e) => {
                e.preventDefault();
                onStartRename(node.path);
              }}
              onKeyDown={itemKeys(node)}
              onContextMenu={itemMenu(node)}
              aria-current={current ? 'page' : undefined}
              title={editable ? undefined : t('tree.readOnly')}
              style={indent}
              className={[
                'focus-inset relative flex items-center gap-1 rounded-sm py-1 pr-2 transition-colors duration-100',
                // The document open in the editor: raised, with a short ink rule inside.
                current ? 'bg-paper-raised' : 'hover:bg-paper hover:text-ink',
                editable ? 'text-ink' : 'text-ink-faint',
                focusRing(node.path),
              ].join(' ')}
            >
              {current && (
                <span
                  aria-hidden="true"
                  className="absolute inset-y-1.5 left-0.5 w-0.5 rounded-sm bg-ink"
                />
              )}
              <span aria-hidden="true" className="w-3 shrink-0" />
              <FileTypeBadge name={node.name} />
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

  return (
    <>
      {render(nodes, 0, '')}
      {menu && (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          label={t('tree.menu', { name: menu.node.name })}
          items={menuFor(menu.node)}
          onClose={(refocus) => {
            if (refocus) menu.trigger.focus();
            setMenu(null);
          }}
        />
      )}
    </>
  );
}
