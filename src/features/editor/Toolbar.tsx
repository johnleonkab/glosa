import type { Editor } from '@tiptap/core';
import { useEditorState } from '@tiptap/react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

interface ToolbarProps {
  editor: Editor;
  onLink: () => void;
  onImage: () => void;
}

type Level = 1 | 2 | 3 | 4 | 5 | 6;

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.userAgent);

function shortcut(key: string, shift = false): string {
  return isMac ? `⌘${shift ? '⇧' : ''}${key}` : `Ctrl+${shift ? 'Shift+' : ''}${key}`;
}
const LEVELS: Level[] = [1, 2, 3, 4, 5, 6];

/**
 * Formatting controls. Glyphs are typographic, not an icon set; every control has an
 * accessible name and a tooltip. Everything here is also reachable by Markdown shortcuts
 * typed directly in the text (# , - , 1. , > , ``` …) and by keyboard shortcuts.
 */
export function Toolbar({ editor, onLink, onImage }: ToolbarProps) {
  const { t } = useTranslation();
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      level: LEVELS.find((level) => e.isActive('heading', { level })) ?? 0,
      bold: e.isActive('bold'),
      italic: e.isActive('italic'),
      strike: e.isActive('strike'),
      code: e.isActive('code'),
      link: e.isActive('link'),
      bulletList: e.isActive('bulletList'),
      orderedList: e.isActive('orderedList'),
      taskList: e.isActive('taskList'),
      blockquote: e.isActive('blockquote'),
      codeBlock: e.isActive('codeBlock'),
      table: e.isActive('table'),
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
    }),
  });

  const chain = () => editor.chain().focus();

  return (
    <div
      role="toolbar"
      aria-label={t('toolbar.label')}
      className="flex flex-wrap items-center gap-x-1 gap-y-1 border-b border-rule bg-paper px-3 py-1.5"
    >
      <label className="sr-only" htmlFor="block-type">
        {t('toolbar.blockType')}
      </label>
      <select
        id="block-type"
        value={state.level}
        onChange={(e) => {
          const level = Number(e.target.value);
          if (level === 0) chain().setParagraph().run();
          else
            chain()
              .setHeading({ level: level as Level })
              .run();
        }}
        className="h-7 cursor-pointer rounded-sm border border-rule bg-paper px-1.5 text-meta text-ink"
      >
        <option value={0}>{t('toolbar.paragraph')}</option>
        {LEVELS.map((level) => (
          <option key={level} value={level}>
            {t('toolbar.heading', { level })}
          </option>
        ))}
      </select>

      <Divider />
      <Tool
        label={t('toolbar.bold')}
        keys={shortcut('B')}
        active={state.bold}
        onClick={() => chain().toggleBold().run()}
      >
        <span className="font-serif font-bold">B</span>
      </Tool>
      <Tool
        label={t('toolbar.italic')}
        keys={shortcut('I')}
        active={state.italic}
        onClick={() => chain().toggleItalic().run()}
      >
        <span className="font-serif italic">I</span>
      </Tool>
      <Tool
        label={t('toolbar.strike')}
        keys={shortcut('S', true)}
        active={state.strike}
        onClick={() => chain().toggleStrike().run()}
      >
        <span className="font-serif line-through">S</span>
      </Tool>
      <Tool
        label={t('toolbar.code')}
        keys={shortcut('E')}
        active={state.code}
        onClick={() => chain().toggleCode().run()}
      >
        <span className="font-mono">`</span>
      </Tool>
      <Tool label={t('toolbar.link')} keys={shortcut('K')} active={state.link} onClick={onLink}>
        <span className="font-serif underline underline-offset-2">a</span>
      </Tool>

      <Divider />
      <Tool
        label={t('toolbar.bulletList')}
        active={state.bulletList}
        onClick={() => chain().toggleBulletList().run()}
      >
        •
      </Tool>
      <Tool
        label={t('toolbar.orderedList')}
        active={state.orderedList}
        onClick={() => chain().toggleOrderedList().run()}
      >
        <span className="font-mono">1.</span>
      </Tool>
      <Tool
        label={t('toolbar.taskList')}
        active={state.taskList}
        onClick={() => chain().toggleTaskList().run()}
      >
        ☐
      </Tool>
      <Tool
        label={t('toolbar.quote')}
        active={state.blockquote}
        onClick={() => chain().toggleBlockquote().run()}
      >
        <span className="font-serif">“</span>
      </Tool>
      <Tool
        label={t('toolbar.codeBlock')}
        active={state.codeBlock}
        onClick={() => chain().toggleCodeBlock().run()}
      >
        <span className="font-mono">{'{}'}</span>
      </Tool>

      <Divider />
      <Tool
        label={t('toolbar.table')}
        onClick={() => chain().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
      >
        <span className="font-mono">▦</span>
      </Tool>
      <Tool label={t('toolbar.image')} onClick={onImage}>
        <span className="font-mono">⧉</span>
      </Tool>
      <Tool label={t('toolbar.divider')} onClick={() => chain().setHorizontalRule().run()}>
        —
      </Tool>

      {state.table && (
        <>
          <Divider />
          <TextTool onClick={() => chain().addRowAfter().run()}>{t('toolbar.addRow')}</TextTool>
          <TextTool onClick={() => chain().addColumnAfter().run()}>
            {t('toolbar.addColumn')}
          </TextTool>
          <TextTool onClick={() => chain().deleteRow().run()}>{t('toolbar.deleteRow')}</TextTool>
          <TextTool onClick={() => chain().deleteColumn().run()}>
            {t('toolbar.deleteColumn')}
          </TextTool>
          <TextTool onClick={() => chain().deleteTable().run()}>
            {t('toolbar.deleteTable')}
          </TextTool>
        </>
      )}

      <div className="ml-auto flex items-center gap-1">
        <Tool
          label={t('toolbar.undo')}
          keys={shortcut('Z')}
          disabled={!state.canUndo}
          onClick={() => chain().undo().run()}
        >
          ↶
        </Tool>
        <Tool
          label={t('toolbar.redo')}
          keys={shortcut('Z', true)}
          disabled={!state.canRedo}
          onClick={() => chain().redo().run()}
        >
          ↷
        </Tool>
      </div>
    </div>
  );
}

function Tool(props: {
  label: string;
  keys?: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  const { label, keys, active, disabled, onClick, children } = props;
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      title={keys ? `${label} (${keys})` : label}
      disabled={disabled}
      // Keep the text selection when clicking a tool.
      onMouseDown={(e) => {
        e.preventDefault();
      }}
      onClick={onClick}
      className={[
        'grid size-7 place-items-center rounded-sm text-ui transition-colors duration-100',
        'disabled:cursor-not-allowed disabled:opacity-40',
        active ? 'bg-ink text-on-ink' : 'text-ink-muted hover:bg-paper-sunken hover:text-ink',
      ].join(' ')}
    >
      <span aria-hidden="true">{children}</span>
    </button>
  );
}

function TextTool({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onMouseDown={(e) => {
        e.preventDefault();
      }}
      onClick={onClick}
      className="h-7 rounded-sm px-2 text-meta text-ink-muted hover:bg-paper-sunken hover:text-ink"
    >
      {children}
    </button>
  );
}

function Divider() {
  return <span aria-hidden="true" className="mx-1 h-4 w-px bg-rule" />;
}
