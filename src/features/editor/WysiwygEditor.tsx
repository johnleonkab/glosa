import { EditorContent, useEditor } from '@tiptap/react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { joinMarkdown, splitMarkdown } from '../../core/markdown/document.ts';
import { Button } from '../../ui/Button';
import { FormDialog } from '../../ui/FormDialog';
import { Notice } from '../../ui/Notice';
import { UploadError, useWorkspace } from '../workspace/workspace-context';
import { DocumentProperties } from './DocumentProperties';
import { markdownExtensions } from './extensions';
import { ImageDialog } from './ImageDialog';
import { Toolbar } from './Toolbar';

interface WysiwygEditorProps {
  /** Repository path of the document; images are stored and resolved relative to it. */
  documentPath: string;
  /** Full file text (frontmatter included). Read once; remount with a key to load another file. */
  initialText: string;
  label: string;
  onChange: (markdown: string) => void;
}

/** Serializing to Markdown on every keystroke is wasteful on long documents. */
const SERIALIZE_DELAY_MS = 150;

function imageFiles(list: FileList | null | undefined): File[] {
  return Array.from(list ?? []).filter((f) => f.type.startsWith('image/'));
}

export function WysiwygEditor({ documentPath, initialText, label, onChange }: WysiwygEditorProps) {
  const { t } = useTranslation();
  const workspace = useWorkspace();
  const [doc] = useState(() => splitMarkdown(initialText));
  const onChangeRef = useRef(onChange);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [dialog, setDialog] = useState<'link' | 'image' | null>(null);
  const [uploading, setUploading] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  // Paste and drop handlers are created once with the editor; they call the latest upload.
  const uploadRef = useRef<(files: File[], pos?: number) => void>(() => undefined);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  const editor = useEditor({
    extensions: markdownExtensions({
      placeholder: t('editor.placeholder'),
      resolveImage: (src) => workspace.resolveImage(documentPath, src),
      missingImageLabel: t('image.missing'),
    }),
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
      handlePaste: (_view, event) => {
        const files = imageFiles(event.clipboardData?.files);
        if (files.length === 0) return false;
        event.preventDefault();
        uploadRef.current(files);
        return true;
      },
      handleDrop: (view, event, _slice, moved) => {
        if (moved) return false;
        const files = imageFiles(event.dataTransfer?.files);
        if (files.length === 0) return false;
        event.preventDefault();
        const pos = view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos;
        uploadRef.current(files, pos);
        return true;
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

  /** Uploads images to the repository, then inserts them where the person put them. */
  const upload = (files: File[], pos?: number) => {
    setDialog(null);
    setUploadError(null);
    for (const file of files) {
      setUploading((n) => n + 1);
      workspace
        .uploadImage(file, documentPath)
        .then(({ src, alt }) => {
          if (editor.isDestroyed) return;
          const at = pos ?? editor.state.selection.to;
          editor.chain().focus().insertContentAt(at, { type: 'image', attrs: { src, alt } }).run();
        })
        .catch((error: unknown) => {
          setUploadError(
            error instanceof UploadError
              ? t(error.reason === 'size' ? 'image.tooBig' : 'image.wrongType')
              : t('image.uploadError'),
          );
        })
        .finally(() => {
          setUploading((n) => n - 1);
        });
    }
  };
  useEffect(() => {
    uploadRef.current = upload;
  });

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

      {(uploading > 0 || uploadError) && (
        <div className="border-b border-rule bg-paper px-4 py-2">
          {uploading > 0 ? (
            <Notice>{t('image.uploading', { count: uploading })}</Notice>
          ) : (
            <Notice
              tone="change"
              action={
                <Button
                  variant="quiet"
                  onClick={() => {
                    setUploadError(null);
                  }}
                >
                  {t('common.dismiss')}
                </Button>
              }
            >
              {uploadError}
            </Notice>
          )}
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto">
        {doc.frontmatter && <DocumentProperties frontmatter={doc.frontmatter} />}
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

      <ImageDialog
        open={dialog === 'image'}
        onCancel={() => {
          setDialog(null);
          editor.commands.focus();
        }}
        onUpload={(file) => {
          upload([file]);
        }}
        onInsertUrl={(src, alt) => {
          editor.chain().focus().setImage({ src, alt }).run();
          setDialog(null);
        }}
      />
    </div>
  );
}
