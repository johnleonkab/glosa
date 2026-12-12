import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { checkName, joinPath, withMarkdownExtension } from '../../core/paths.ts';
import { Button } from '../../ui/Button';
import { Notice } from '../../ui/Notice';
import { isAlreadyExists } from './workspace-context';

export type CreateKind = 'document' | 'folder';

interface CreateDialogProps {
  kind: CreateKind | null;
  /** All folders in the repository ('' is the top level). */
  folders: string[];
  defaultFolder: string;
  exists: (path: string) => boolean;
  onCancel: () => void;
  onCreate: (kind: CreateKind, folder: string, name: string) => Promise<void>;
}

/** Creates a document or a folder. Both are saved to GitHub right away. */
export function CreateDialog(props: CreateDialogProps) {
  const { kind, folders, defaultFolder, exists, onCancel, onCreate } = props;
  const { t } = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [name, setName] = useState('');
  const [folder, setFolder] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (kind && !dialog.open) {
      setName('');
      setFolder(defaultFolder);
      setError(null);
      setBusy(false);
      dialog.showModal();
    } else if (!kind && dialog.open) {
      dialog.close();
    }
    // defaultFolder is read when the dialog opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind]);

  const submit = async () => {
    if (!kind) return;
    const problem = checkName(name);
    if (problem) {
      setError(t(`create.problem.${problem}`));
      return;
    }
    const target = joinPath(
      folder,
      kind === 'document' ? withMarkdownExtension(name) : name.trim(),
    );
    if (exists(target)) {
      setError(t('create.exists'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onCreate(kind, folder, name);
    } catch (e) {
      setError(isAlreadyExists(e) ? t('create.exists') : t('create.error'));
      setBusy(false);
    }
  };

  const title = kind === 'folder' ? t('create.folderTitle') : t('create.documentTitle');

  return (
    <dialog
      ref={ref}
      aria-labelledby={`${id}-title`}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onCancel();
      }}
      className="m-auto w-[min(30rem,calc(100vw-2rem))] rounded-md border border-rule-strong bg-paper-raised p-0 text-ink shadow-sheet backdrop:bg-ink/30"
    >
      <form
        className="p-6"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <h2 id={`${id}-title`} className="font-serif text-lede font-medium">
          {title}
        </h2>

        <label className="mt-5 block font-medium" htmlFor={`${id}-name`}>
          {t('create.name')}
        </label>
        <div className="mt-2 flex items-center gap-2">
          <input
            id={`${id}-name`}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setError(null);
            }}
            maxLength={120}
            required
            // eslint-disable-next-line jsx-a11y/no-autofocus -- first field of a modal dialog
            autoFocus
            className="h-10 min-w-0 flex-1 rounded-sm border border-rule-strong bg-paper px-3 text-ui"
          />
          {kind === 'document' && <span className="font-mono text-meta text-ink-faint">.md</span>}
        </div>

        <label className="mt-4 block font-medium" htmlFor={`${id}-folder`}>
          {t('create.location')}
        </label>
        <select
          id={`${id}-folder`}
          value={folder}
          onChange={(e) => {
            setFolder(e.target.value);
          }}
          className="mt-2 h-10 w-full rounded-sm border border-rule-strong bg-paper px-2 font-mono text-meta"
        >
          {folders.map((f) => (
            <option key={f} value={f}>
              {f === '' ? t('create.topLevel') : `${f}/`}
            </option>
          ))}
        </select>

        <p className="mt-4 text-meta text-ink-faint">
          {kind === 'folder' ? t('create.folderNote') : t('create.documentNote')}
        </p>

        {error && (
          <div className="mt-4">
            <Notice tone="change">{error}</Notice>
          </div>
        )}

        <div className="mt-6 flex justify-end gap-2">
          <Button variant="quiet" onClick={onCancel} disabled={busy}>
            {t('save.cancel')}
          </Button>
          <Button variant="primary" type="submit" disabled={busy || !name.trim()}>
            {busy ? t('create.creating') : t('create.confirm')}
          </Button>
        </div>
      </form>
    </dialog>
  );
}
