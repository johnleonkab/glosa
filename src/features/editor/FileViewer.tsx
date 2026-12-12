import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { fileKind, mimeForImage } from '../../core/files.ts';
import type { FileContent } from '../../core/github/types.ts';

/** Read-only view for anything Glosa can't edit. */
export function FileViewer({
  content,
  editable,
  toggle,
}: {
  content: FileContent;
  editable: boolean;
  toggle: ReactNode;
}) {
  const { t } = useTranslation();
  const kind = fileKind(content.path);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-11 shrink-0 items-center gap-3 border-b border-rule px-4">
        <p className="min-w-0 flex-1 truncate text-meta text-ink-faint">
          {editable ? '' : t('editor.readOnlyNotice')}
        </p>
        {toggle}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {content.kind === 'text' && (
          <pre className="overflow-x-auto px-6 py-6 font-mono text-meta leading-relaxed text-ink">
            {content.text}
          </pre>
        )}
        {content.kind === 'binary' && kind === 'image' && content.base64 && (
          <div className="flex justify-center p-8">
            <img
              src={`data:${mimeForImage(content.path)};base64,${content.base64}`}
              alt={content.path.split('/').pop() ?? ''}
              className="max-h-[75vh] max-w-full rounded-md border border-rule bg-paper-raised"
            />
          </div>
        )}
        {content.kind === 'binary' && (kind !== 'image' || !content.base64) && (
          <p className="p-8 text-ink-muted">
            {content.base64 ? t('editor.binary') : t('editor.tooLarge')}
          </p>
        )}
      </div>
    </div>
  );
}
