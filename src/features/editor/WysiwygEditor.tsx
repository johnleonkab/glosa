import { EditorContent, useEditor } from '@tiptap/react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { joinMarkdown, splitMarkdown } from '../../core/markdown/document.ts';
import { FormDialog } from '../../ui/FormDialog';
import { Button } from '../../ui/Button';
import { markdownExtensions } from './extensions';
import { Toolbar } from './Toolbar';

interface WysiwygEditorProps {
  /** Full file text (frontmatter included). Read once; remount with a key to load another file. */
  initialText: string;
  label: string;
  onChange: (markdown: string) => void;
}

/** Serializing to Markdown on every keystroke is wasteful on long documents. */
const SERIALIZE_DELAY_MS = 150;

export function WysiwygEditor({ initialText, label, onChange }: WysiwygEditorProps) {
  const { t } = useTranslation();
  const [doc] = useState(() => splitMarkdown(initialText));
  const onChangeRef = useRef(onChange);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [dialog, setDialog] = useState<'link' | 'image' | null>(null);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  const editor = useEditor({
    extensions: markdownExtensions({ placeholder: t('editor.placeholder') }),
    content: doc.body,
    contentType: 'markdown',
    immediatelyRender: true,
    shouldRerenderOnTransaction: false,
    editorProps: {
      attributes: {
        class: 'prose-glosa glosa-editor mx-auto px-6 pb-[40vh] pt-10 focus:outline-none',
        'aria-label': label,
        'aria-multiline': 'true',
        role: 'textbox',
        spellcheck: 'true',
      },
      handleKeyDown: (_view, event) => {
        if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
          event.preventDefault();
          setDialog('link');
          return true;
        }
        return false;
      },
    },
    onUpdate: ({ editor: e }) => {
      clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        onChangeRef.current(joinMarkdown(doc, e.getMarkdown()));
      }, SERIALIZE_DELAY_MS);
    },
  });

  // Flush a pending change when the editor goes away (switching files, leaving the page).
  useEffect(
    () => () => {
      if (timer.current !== undefined) {
        clearTimeout(timer.current);
        if (!editor.isDestroyed) onChangeRef.current(joinMarkdown(doc, editor.getMarkdown()));
      }
    },
    [editor, doc],
  );

  const linkHref = (): string => {
    const href: unknown = editor.getAttributes('link').href;
    return typeof href === 'string' ? href : '';
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <Toolbar
        editor={editor}
        onLink={() => {
          setDialog('link');
        }}
        onImage={() => {
          setDialog('image');
        }}
      />

      <div className="min-h-0 flex-1 overflow-y-auto">
        {doc.frontmatter && (
          <details className="mx-auto mt-6 max-w-[68ch] px-6 text-meta text-ink-faint">
            <summary className="cursor-pointer font-mono">{t('editor.frontmatter')}</summary>
            <pre className="mt-2 overflow-x-auto border-l-2 border-rule-strong pl-3 font-mono">
              {doc.frontmatter.trim()}
            </pre>
          </details>
        )}
        <EditorContent editor={editor} />
      </div>

      <FormDialog
        open={dialog === 'link'}
        title={t('link.title')}
        fields={[
          {
            name: 'href',
            label: t('link.url'),
            hint: t('link.urlHint'),
            type: 'url',
            required: true,
          },
        ]}
        initialValues={{ href: linkHref() }}
        confirmLabel={t('link.apply')}
        cancelLabel={t('save.cancel')}
        extraAction={
          linkHref() ? (
            <Button
              variant="quiet"
              onClick={() => {
                editor.chain().focus().extendMarkRange('link').unsetLink().run();
                setDialog(null);
              }}
            >
              {t('link.remove')}
            </Button>
          ) : null
        }
        onCancel={() => {
          setDialog(null);
          editor.commands.focus();
        }}
        onConfirm={({ href = '' }) => {
          const chain = editor.chain().focus().extendMarkRange('link');
          if (editor.state.selection.empty && !editor.isActive('link')) {
            chain
              .insertContent({
                type: 'text',
                text: href,
                marks: [{ type: 'link', attrs: { href } }],
              })
              .run();
          } else {
            chain.setLink({ href: href.trim() }).run();
          }
          setDialog(null);
        }}
      />

      <FormDialog
        open={dialog === 'image'}
        title={t('image.title')}
        fields={[
          { name: 'src', label: t('image.url'), type: 'url', required: true },
          { name: 'alt', label: t('image.alt'), hint: t('image.altHint') },
        ]}
        initialValues={{ src: '', alt: '' }}
        confirmLabel={t('image.insert')}
        cancelLabel={t('save.cancel')}
        onCancel={() => {
          setDialog(null);
          editor.commands.focus();
        }}
        onConfirm={({ src = '', alt = '' }) => {
          editor.chain().focus().setImage({ src: src.trim(), alt: alt.trim() }).run();
          setDialog(null);
        }}
      />
    </div>
  );
}
