import { useTranslation } from 'react-i18next';
import { fileKind, mimeForImage } from '../../core/files.ts';
import type { FileContent } from '../../core/github/types.ts';
import { Notice } from '../../ui/Notice';
import { MarkdownPreview } from './MarkdownPreview';

/** Read-only view for anything Glosa can't edit. */
export function FileViewer({ content, editable }: { content: FileContent; editable: boolean }) {
  const { t } = useTranslation();
  const kind = fileKind(content.path);

  return (
    <div className="h-full overflow-y-auto">
      {!editable && (
        <div className="border-b border-rule px-4 py-2">
          <Notice>{t('editor.readOnlyNotice')}</Notice>
        </div>
      )}
      {content.kind === 'text' && kind === 'markdown' && <MarkdownPreview text={content.text} />}
      {content.kind === 'text' && kind !== 'markdown' && (
        <pre className="overflow-x-auto px-6 py-6 font-mono text-meta leading-relaxed text-ink">
          {content.text}
        </pre>
      )}
      {content.kind === 'binary' && kind === 'image' && content.base64 && (
        <div className="flex justify-center p-8">
          <img
            src={`data:${mimeForImage(content.path)};base64,${content.base64}`}
            alt={content.path.split('/').pop() ?? ''}
            className="max-h-[75vh] max-w-full border border-rule bg-paper-raised"
          />
        </div>
      )}
      {content.kind === 'binary' && (kind !== 'image' || !content.base64) && (
        <p className="p-8 text-ink-muted">
          {content.base64 ? t('editor.binary') : t('editor.tooLarge')}
        </p>
      )}
    </div>
  );
}
