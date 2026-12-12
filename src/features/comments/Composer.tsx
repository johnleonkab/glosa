import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { RepoRef } from '../../core/github/types.ts';
import { Button } from '../../ui/Button';
import { shortcut } from '../../ui/shortcuts';
import { useMentionable } from './useComments';

interface ComposerProps {
  repo: RepoRef;
  label: string;
  placeholder: string;
  submitLabel: string;
  /** Put the cursor in the field when it appears (a new comment the person just asked for). */
  focusOnMount?: boolean;
  onSubmit: (text: string) => Promise<void>;
  onCancel?: () => void;
}

/** Where people write comments: @ suggests people with access to the repository. */
export function Composer(props: ComposerProps) {
  const { repo, label, placeholder, submitLabel, focusOnMount, onSubmit, onCancel } = props;
  const { t } = useTranslation();
  const id = useId();
  const area = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [mention, setMention] = useState<{ query: string; start: number } | null>(null);
  const [active, setActive] = useState(0);
  const people = useMentionable(repo, mention !== null).data ?? [];

  const suggestions = mention
    ? people
        .filter((p) => p.login.toLowerCase().startsWith(mention.query.toLowerCase()))
        .slice(0, 6)
    : [];
  const listOpen = mention !== null && suggestions.length > 0;

  useEffect(() => {
    if (focusOnMount) area.current?.focus();
  }, [focusOnMount]);

  // Grow with the text, up to a limit.
  useEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 240)}px`;
  }, [text]);

  const detectMention = (value: string, caret: number) => {
    const match = /(^|[\s(])@([A-Za-z\d-]*)$/.exec(value.slice(0, caret));
    setMention(
      match ? { query: match[2] ?? '', start: caret - (match[2]?.length ?? 0) - 1 } : null,
    );
    setActive(0);
  };

  const insertMention = (login: string) => {
    if (!mention || !area.current) return;
    const caret = area.current.selectionStart;
    const next = `${text.slice(0, mention.start)}@${login} ${text.slice(caret)}`;
    setText(next);
    setMention(null);
    const pos = mention.start + login.length + 2;
    requestAnimationFrame(() => {
      area.current?.setSelectionRange(pos, pos);
      area.current?.focus();
    });
  };

  const submit = async () => {
    const value = text.trim();
    if (!value || busy) return;
    setBusy(true);
    setError(false);
    try {
      await onSubmit(value);
      setText('');
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <textarea
        ref={area}
        id={id}
        value={text}
        rows={2}
        placeholder={placeholder}
        disabled={busy}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={listOpen}
        aria-controls={`${id}-people`}
        aria-activedescendant={listOpen ? `${id}-person-${active}` : undefined}
        onChange={(e) => {
          setText(e.target.value);
          detectMention(e.target.value, e.target.selectionStart);
        }}
        onKeyDown={(e) => {
          if (listOpen) {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault();
              const step = e.key === 'ArrowDown' ? 1 : -1;
              setActive((i) => (i + step + suggestions.length) % suggestions.length);
              return;
            }
            if (e.key === 'Enter' || e.key === 'Tab') {
              e.preventDefault();
              const person = suggestions[active];
              if (person) insertMention(person.login);
              return;
            }
            if (e.key === 'Escape') {
              e.preventDefault();
              setMention(null);
              return;
            }
          }
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            void submit();
          } else if (e.key === 'Escape' && onCancel) {
            e.preventDefault();
            onCancel();
          }
        }}
        onBlur={() => {
          // Let a click on a suggestion land first.
          setTimeout(() => {
            setMention(null);
          }, 150);
        }}
        className="block w-full resize-none rounded-sm border border-rule-strong bg-paper-raised px-2.5 py-2 text-ui leading-relaxed text-ink placeholder:text-ink-faint focus:border-lapis focus:outline-none"
      />

      {listOpen && (
        <ul
          id={`${id}-people`}
          role="listbox"
          aria-label={t('comments.people')}
          className="absolute left-0 right-0 top-full z-20 mt-1 rounded-lg border border-rule-strong bg-paper-raised py-1 shadow-sheet"
        >
          {suggestions.map((person, i) => (
            <li
              key={person.login}
              id={`${id}-person-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => {
                e.preventDefault();
                insertMention(person.login);
              }}
              onMouseEnter={() => {
                setActive(i);
              }}
              className={`mx-1 flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1 text-ui ${i === active ? 'bg-paper-sunken' : ''}`}
            >
              {person.avatarUrl && (
                <img
                  src={person.avatarUrl}
                  alt=""
                  width={16}
                  height={16}
                  className="size-4 rounded-sm"
                />
              )}
              {person.login}
            </li>
          ))}
        </ul>
      )}

      {error && <p className="mt-1 text-meta text-rubric">{t('comments.sendError')}</p>}

      <div className="mt-2 flex items-center justify-end gap-2">
        <span className="mr-auto text-meta text-ink-faint">{shortcut('↵')}</span>
        {onCancel && (
          <Button variant="quiet" onClick={onCancel} disabled={busy}>
            {t('save.cancel')}
          </Button>
        )}
        <Button
          variant="primary"
          className="h-8 px-3"
          disabled={busy || !text.trim()}
          onClick={() => void submit()}
        >
          {busy ? t('comments.sending') : submitLabel}
        </Button>
      </div>
    </div>
  );
}
