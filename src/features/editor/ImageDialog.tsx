import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../ui/Button';
import { buttonClass } from '../../ui/button-class';
import { IMAGE_TYPES } from '../workspace/workspace-context';

interface ImageDialogProps {
  open: boolean;
  onCancel: () => void;
  /** Upload a file from the computer. */
  onUpload: (file: File) => void;
  /** Insert an image from a web address. */
  onInsertUrl: (src: string, alt: string) => void;
}

export function ImageDialog({ open, onCancel, onUpload, onInsertUrl }: ImageDialogProps) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [src, setSrc] = useState('');
  const [alt, setAlt] = useState('');

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setSrc('');
      setAlt('');
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={`${id}-title`}
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
      className="m-auto w-[min(30rem,calc(100vw-2rem))] rounded-md border border-rule-strong bg-paper-raised p-0 text-ink shadow-sheet backdrop:bg-ink/30"
    >
      <div className="p-6">
        <h2 id={`${id}-title`} className="font-serif text-lede font-medium">
          {t('image.title')}
        </h2>

        <div className="mt-5">
          <label htmlFor={`${id}-file`} className={buttonClass('primary', 'cursor-pointer')}>
            {t('image.upload')}
          </label>
          <input
            id={`${id}-file`}
            type="file"
            accept={IMAGE_TYPES.join(',')}
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) onUpload(file);
            }}
          />
          <p className="mt-2 text-meta text-ink-faint">{t('image.uploadHint')}</p>
        </div>

        <form
          className="mt-6 border-t border-rule pt-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (src.trim()) onInsertUrl(src.trim(), alt.trim());
          }}
        >
          <p className="text-ink-muted">{t('image.orUrl')}</p>
          <label className="mt-3 block font-medium" htmlFor={`${id}-src`}>
            {t('image.url')}
          </label>
          <input
            id={`${id}-src`}
            type="url"
            value={src}
            onChange={(e) => {
              setSrc(e.target.value);
            }}
            className="mt-2 h-10 w-full rounded-sm border border-rule-strong bg-paper px-3 font-mono text-ui"
          />
          <label className="mt-4 block font-medium" htmlFor={`${id}-alt`}>
            {t('image.alt')}
          </label>
          <input
            id={`${id}-alt`}
            value={alt}
            onChange={(e) => {
              setAlt(e.target.value);
            }}
            aria-describedby={`${id}-alt-hint`}
            className="mt-2 h-10 w-full rounded-sm border border-rule-strong bg-paper px-3 text-ui"
          />
          <p id={`${id}-alt-hint`} className="mt-2 text-meta text-ink-faint">
            {t('image.altHint')}
          </p>
          <div className="mt-6 flex justify-end gap-2">
            <Button variant="quiet" onClick={onCancel}>
              {t('save.cancel')}
            </Button>
            <Button variant="outline" type="submit" disabled={!src.trim()}>
              {t('image.insert')}
            </Button>
          </div>
        </form>
      </div>
    </dialog>
  );
}
