import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { isEditable } from '../../core/files.ts';
import type { TreeNode } from '../../core/github/types.ts';

interface FileTreeProps {
  nodes: TreeNode[];
  currentPath: string | undefined;
  hrefFor: (path: string) => string;
  onNavigate?: () => void;
}

function ancestorsOf(path: string | undefined): Set<string> {
  const set = new Set<string>();
  if (!path) return set;
  const parts = path.split('/');
  for (let i = 1; i < parts.length; i++) set.add(parts.slice(0, i).join('/'));
  return set;
}

export function FileTree({ nodes, currentPath, hrefFor, onNavigate }: FileTreeProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(() => ancestorsOf(currentPath));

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
          return (
            <li key={node.path}>
              <button
                type="button"
                aria-expanded={expanded}
                onClick={() => {
                  toggle(node.path);
                }}
                style={indent}
                className="flex w-full items-center gap-1.5 rounded-sm py-1 pr-2 text-left text-ink-muted hover:bg-paper hover:text-ink"
              >
                <span aria-hidden="true" className="w-3 font-mono text-meta text-ink-faint">
                  {expanded ? '−' : '+'}
                </span>
                <span className="truncate">{node.name}</span>
              </button>
              {expanded && render(node.children, depth + 1)}
            </li>
          );
        }
        const editable = isEditable(node.path);
        const current = node.path === currentPath;
        return (
          <li key={node.path}>
            <Link
              to={hrefFor(node.path)}
              onClick={onNavigate}
              aria-current={current ? 'page' : undefined}
              title={editable ? undefined : t('tree.readOnly')}
              style={indent}
              className={[
                'flex items-center gap-1.5 rounded-sm border-l-2 py-1 pr-2',
                current
                  ? 'border-rubric bg-paper text-ink'
                  : 'border-transparent hover:bg-paper hover:text-ink',
                editable ? 'text-ink' : 'text-ink-faint',
              ].join(' ')}
            >
              <span aria-hidden="true" className="w-3" />
              <span className={`truncate ${editable ? 'font-medium' : ''}`}>{node.name}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );

  return render(nodes, 0);
}
