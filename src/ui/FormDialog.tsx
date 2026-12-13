import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Button } from './Button';

export interface FormField {
  name: string;
  label: string;
  hint?: string;
  type?: 'text' | 'url';
  required?: boolean;
}

interface FormDialogProps {
  open: boolean;
  title: string;
  /** A sentence under the title (what will happen). */
  description?: string;
  /** Style the confirm button as destructive. */
  danger?: boolean;
  fields: FormField[];
  initialValues: Record<string, string>;
  confirmLabel: string;
  cancelLabel: string;
  /** Optional secondary action shown on the left, e.g. "Remove link". */
  extraAction?: ReactNode;
  onConfirm: (values: Record<string, string>) => void;
  onCancel: () => void;
}

/** Small native <dialog> form: focus trap, Escape and backdrop come from the browser. */
export function FormDialog(props: FormDialogProps) {
  const { open, title, fields, initialValues, confirmLabel, cancelLabel, extraAction } = props;
  const { description, danger = false } = props;
  const { onConfirm, onCancel } = props;
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [values, setValues] = useState<Record<string, string>>(initialValues);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setValues(initialValues);
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
    // initialValues are read when the dialog opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const missing = fields.some((f) => f.required && !values[f.name]?.trim());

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
      <form
        className="p-6"
        onSubmit={(e) => {
          e.preventDefault();
          if (!missing) onConfirm(values);
        }}
      >
        <h2 id={`${id}-title`} className="font-serif text-lede font-medium">
          {title}
        </h2>
        {description && <p className="mt-2 text-ink-muted">{description}</p>}
        {fields.map((field, index) => (
          <div key={field.name} className="mt-5">
            <label className="block font-medium" htmlFor={`${id}-${field.name}`}>
              {field.label}
            </label>
            <input
              id={`${id}-${field.name}`}
              type={field.type ?? 'text'}
              value={values[field.name] ?? ''}
              required={field.required}
              onChange={(e) => {
                setValues((v) => ({ ...v, [field.name]: e.target.value }));
              }}
              aria-describedby={field.hint ? `${id}-${field.name}-hint` : undefined}
              // eslint-disable-next-line jsx-a11y/no-autofocus -- first field of a modal dialog
              autoFocus={index === 0}
              className="mt-2 h-10 w-full rounded-sm border border-rule-strong bg-paper px-3 text-ui"
            />
            {field.hint && (
              <p id={`${id}-${field.name}-hint`} className="mt-2 text-meta text-ink-faint">
                {field.hint}
              </p>
            )}
          </div>
        ))}
        <div className="mt-6 flex items-center gap-2">
          <div className="flex-1">{extraAction}</div>
          <Button variant="quiet" onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button
            variant="primary"
            type="submit"
            disabled={missing}
            // The only destructive confirmation gets the correction red, never a new variant.
            className={danger ? 'bg-rubric! hover:bg-rubric/85!' : ''}
          >
            {confirmLabel}
          </Button>
        </div>
      </form>
    </dialog>
  );
}
