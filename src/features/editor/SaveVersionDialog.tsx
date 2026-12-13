import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../ui/Button';
import { Notice } from '../../ui/Notice';

interface SaveVersionDialogProps {
  open: boolean;
  fileName: string;
  saving: boolean;
  error: string | null;
  onCancel: () => void;
  onConfirm: (message: string) => void;
}

/** Native <dialog>: focus trapping, Escape and the backdrop come from the browser. */
export function SaveVersionDialog(props: SaveVersionDialogProps) {
  const { open, fileName, saving, error, onCancel, onConfirm } = props;
  const { t } = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const hintId = useId();
  const [message, setMessage] = useState('');

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setMessage(t('save.defaultMessage', { file: fileName }));
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open, fileName, t]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        if (!saving) onCancel();
      }}
      className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-lg border border-rule-strong bg-paper-raised p-0 text-ink shadow-sheet backdrop:bg-ink/30"
    >
      <form
        method="dialog"
        className="p-6"
        onSubmit={(e) => {
          e.preventDefault();
          const trimmed = message.trim();
          if (trimmed) onConfirm(trimmed);
        }}
      >
        <h2 id={titleId} className="font-serif text-lede font-medium">
          {t('save.title')}
        </h2>
        <p className="mt-2 text-ink-muted">{t('save.body')}</p>

        <label className="mt-5 block font-medium" htmlFor={`${titleId}-msg`}>
          {t('save.messageLabel')}
        </label>
        <input
          id={`${titleId}-msg`}
          value={message}
          onChange={(e) => {
            setMessage(e.target.value);
          }}
          aria-describedby={hintId}
          maxLength={200}
          required
          // eslint-disable-next-line jsx-a11y/no-autofocus -- first field of a modal dialog
          autoFocus
          className="mt-2 h-10 w-full rounded-sm border border-rule-strong bg-paper px-3 font-serif text-body"
        />
        <p id={hintId} className="mt-2 text-meta text-ink-faint">
          {t('save.messageHint')}
        </p>

        {error && (
          <div className="mt-4">
            <Notice tone="change">{error}</Notice>
          </div>
        )}

        <div className="mt-6 flex justify-end gap-2">
          <Button variant="quiet" onClick={onCancel} disabled={saving}>
            {t('save.cancel')}
          </Button>
          <Button variant="primary" type="submit" disabled={saving || !message.trim()}>
            {saving ? t('editor.saving') : t('save.confirm')}
          </Button>
        </div>
      </form>
    </dialog>
  );
}
