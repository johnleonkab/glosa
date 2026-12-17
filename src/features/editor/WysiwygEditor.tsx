import { EditorContent, useEditor } from '@tiptap/react';
import { BubbleMenu } from '@tiptap/react/menus';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { createAnchor, locateAnchor, type TextAnchor } from '../../core/comments/anchor.ts';
import { joinMarkdown, splitMarkdown } from '../../core/markdown/document.ts';
import { Button } from '../../ui/Button';
import { FormDialog } from '../../ui/FormDialog';
import { CommentIcon } from '../../ui/icons';
import { SHORTCUTS, matchesShortcut, shortcutLabel } from '../../ui/shortcuts';
import { Notice } from '../../ui/Notice';
import { UploadError, useWorkspace } from '../workspace/workspace-context';
import { commentHighlightsKey, type HighlightRange } from './comment-highlights';
import { docText } from './doc-text';
import { DocumentProperties } from './DocumentProperties';
import type { FolderSchema } from '../properties/useFolderSchema';
import { markdownExtensions } from './extensions';
import { ImageDialog } from './ImageDialog';
import { Toolbar } from './Toolbar';

/** Comments shown on the text, and how the editor reports back to the comments column. */
export interface EditorComments {
  items: { id: string; quote: TextAnchor; pending: boolean }[];
  active: string | null;
  onActivate: (id: string) => void;
  /** The person asked to comment on the selected text. */
  onComment: (quote: TextAnchor) => void;
  /** Where each quote is in the current text; null when it no longer exists. */
  onPositions: (positions: Record<string, number | null>) => void;
}

interface WysiwygEditorProps {
  comments?: EditorComments;
  /** Repository path of the document; images are stored and resolved relative to it. */
  documentPath: string;
  /** Full file text (frontmatter included). Read once; remount with a key to load another file. */
  initialText: string;
  label: string;
  onChange: (markdown: string) => void;
  /** The folder's properties format, for the properties panel. */
  schema: FolderSchema;
  onOpenFormat: (path: string) => void;
}

/** Serializing to Markdown on every keystroke is wasteful on long documents. */
const SERIALIZE_DELAY_MS = 150;

function imageFiles(list: FileList | null | undefined): File[] {
  return Array.from(list ?? []).filter((f) => f.type.startsWith('image/'));
}

export function WysiwygEditor({
  documentPath,
  initialText,
  label,
  onChange,
  comments,
  schema,
  onOpenFormat,
}: WysiwygEditorProps) {
  const { t } = useTranslation();
  const workspace = useWorkspace();
  const [doc] = useState(() => splitMarkdown(initialText));
  // Properties are edited outside the text editor; the latest block is joined back on save.
  const [frontmatter, setFrontmatter] = useState(doc.frontmatter);
  const frontmatterRef = useRef(doc.frontmatter);
  const joined = useCallback(
    (body: string) => joinMarkdown({ ...doc, frontmatter: frontmatterRef.current }, body),
    [doc],
  );
  const onChangeRef = useRef(onChange);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [dialog, setDialog] = useState<'link' | 'image' | null>(null);
  const [uploading, setUploading] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  // Paste and drop handlers are created once with the editor; they call the latest upload.
  const uploadRef = useRef<(files: File[], pos?: number) => void>(() => undefined);

  const commentsRef = useRef(comments);
  const highlightTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const lastPositions = useRef('');

  useEffect(() => {
    onChangeRef.current = onChange;
    commentsRef.current = comments;
  });

  const editor = useEditor({
    extensions: markdownExtensions({
      placeholder: t('editor.placeholder'),
      resolveImage: (src) => workspace.resolveImage(documentPath, src),
      missingImageLabel: t('image.missing'),
      mermaidLabels: {
        view: t('mermaid.view'),
        diagram: t('mermaid.diagram'),
        code: t('mermaid.code'),
        alt: t('mermaid.alt'),
        loading: t('mermaid.loading'),
        error: t('mermaid.error'),
      },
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
      handleClick: (_view, _pos, event) => {
        const target = event.target instanceof Element ? event.target : null;
        const id = target?.closest<HTMLElement>('[data-comment]')?.dataset.comment;
        if (id) commentsRef.current?.onActivate(id);
        return false;
      },
      handleKeyDown: (_view, event) => {
        // ⌘⌥M / Ctrl+Alt+M: comment on the selection, as in most document editors.
        if (matchesShortcut(event, SHORTCUTS.comment)) {
          event.preventDefault();
          startCommentRef.current();
          return true;
        }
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
      clearTimeout(highlightTimer.current);
      highlightTimer.current = setTimeout(() => {
        syncHighlightsRef.current();
      }, 250);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        // Nothing is pending any more: unmounting must not report this text again.
        timer.current = undefined;
        onChangeRef.current(joined(e.getMarkdown()));
      }, SERIALIZE_DELAY_MS);
    },
  });

  // Flush a pending change when the editor goes away (switching files, leaving the page).
  useEffect(
    () => () => {
      if (timer.current !== undefined) {
        clearTimeout(timer.current);
        timer.current = undefined;
        if (!editor.isDestroyed) onChangeRef.current(joined(editor.getMarkdown()));
      }
    },
    [editor, joined],
  );

  /** Finds every comment's quote in the current text and paints it. */
  const syncHighlights = () => {
    const current = commentsRef.current;
    if (editor.isDestroyed) return;
    const dt = docText(editor.state.doc);
    const ranges: HighlightRange[] = [];
    const positions: Record<string, number | null> = {};
    for (const item of current?.items ?? []) {
      const range = locateAnchor(dt.text, item.quote);
      positions[item.id] = range ? range.start : null;
      if (range) {
        ranges.push({
          id: item.id,
          from: dt.posAt(range.start),
          to: dt.posAt(range.end),
          pending: item.pending,
          active: item.id === current?.active,
        });
      }
    }
    editor.view.dispatch(
      editor.state.tr.setMeta(commentHighlightsKey, ranges).setMeta('addToHistory', false),
    );
    const key = JSON.stringify(positions);
    if (key !== lastPositions.current) {
      lastPositions.current = key;
      current?.onPositions(positions);
    }
  };
  const syncHighlightsRef = useRef(syncHighlights);

  /** Turns the selection into a comment anchor and hands it to the comments column. */
  const startComment = () => {
    const { from, to, empty } = editor.state.selection;
    if (empty || !commentsRef.current) return;
    const dt = docText(editor.state.doc);
    const start = dt.offsetAt(from);
    const end = dt.offsetAt(to);
    if (end <= start || dt.text.slice(start, end).trim() === '') return;
    commentsRef.current.onComment(createAnchor(dt.text, start, end));
  };
  const startCommentRef = useRef(startComment);

  useEffect(() => {
    syncHighlightsRef.current = syncHighlights;
    startCommentRef.current = startComment;
  });

  // Repaint when comments change or another conversation becomes active.
  const itemsKey = JSON.stringify(comments?.items.map((i) => [i.id, i.quote.exact, i.pending]));
  const active = comments?.active ?? null;
  useEffect(() => {
    syncHighlights();
    // syncHighlights reads the latest props through refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemsKey, active, editor]);

  // Bring the active conversation's text into view.
  useEffect(() => {
    if (!active) return;
    editor.view.dom
      .querySelector(`[data-comment="${CSS.escape(active)}"]`)
      ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [active, editor]);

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
        <DocumentProperties
          frontmatter={frontmatter}
          schema={schema}
          onOpenFormat={onOpenFormat}
          onChange={(next) => {
            frontmatterRef.current = next;
            setFrontmatter(next);
            clearTimeout(timer.current);
            timer.current = undefined;
            onChangeRef.current(joined(editor.getMarkdown()));
          }}
        />
        <EditorContent editor={editor} />
        {comments && (
          <BubbleMenu
            editor={editor}
            shouldShow={({ state }) =>
              !state.selection.empty && state.selection.from !== state.selection.to
            }
            options={{ placement: 'top' }}
          >
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
              }}
              onClick={startComment}
              title={`${t('comments.comment')} (${shortcutLabel(SHORTCUTS.comment)})`}
              className="flex items-center gap-1.5 rounded-sm border border-rule-strong bg-paper-raised px-2.5 py-1 text-meta text-ink shadow-sheet hover:bg-paper-sunken"
            >
              <CommentIcon width={14} height={14} />
              {t('comments.comment')}
            </button>
          </BubbleMenu>
        )}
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
