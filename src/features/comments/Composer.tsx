import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { RepoRef } from '../../core/github/types.ts';
import { Button } from '../../ui/Button';
import { shortcut } from '../../ui/shortcuts';
import type { Person } from '../../core/comments/github.ts';
import { useClaudeSetup, useMentionable } from './useComments';

/** Where Claude's setup is documented (a GitHub Actions workflow in the repository). */
const CLAUDE_SETUP_URL = 'https://github.com/anthropics/claude-code-action#readme';

type Suggestion = { kind: 'claude'; ready: boolean } | { kind: 'person'; person: Person };

interface ComposerProps {
  repo: RepoRef;
  label: string;
  placeholder: string;
  submitLabel: string;
  /** Put the cursor in the field when it appears (a new comment the person just asked for). */
  focusOnMount?: boolean;
  /** A new conversation or a reply: Claude may be set up to answer only one of them. */
  kind?: 'thread' | 'reply';
  onSubmit: (text: string) => Promise<void>;
  onCancel?: () => void;
}

/** Where people write comments: @ suggests people with access to the repository. */
export function Composer(props: ComposerProps) {
  const { repo, label, placeholder, submitLabel, focusOnMount, onSubmit, onCancel } = props;
  const kind = props.kind ?? 'thread';
  const { t } = useTranslation();
  const id = useId();
  const area = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [mention, setMention] = useState<{ query: string; start: number } | null>(null);
  const [active, setActive] = useState(0);
  const people = useMentionable(repo, mention !== null).data ?? [];
  const claudeQuery = useClaudeSetup(repo, true);
  const claude = claudeQuery.data ?? null;
  const claudeReady = claude !== null && (kind === 'thread' ? claude.newThreads : claude.replies);
  const trigger = claude?.trigger ?? '@claude';

  const query = mention?.query.toLowerCase() ?? '';
  const suggestions: Suggestion[] = mention
    ? [
        ...('claude'.startsWith(query) ||
        trigger.replace(/^[@/]/, '').toLowerCase().startsWith(query)
          ? [{ kind: 'claude' as const, ready: claudeReady }]
          : []),
        ...people
          .filter((p) => p.login.toLowerCase().startsWith(query))
          .slice(0, 6)
          .map((person) => ({ kind: 'person' as const, person })),
      ]
    : [];

  // Tell the person, before sending, whether Claude will actually answer.
  const callsClaude =
    (claude !== null && text.toLowerCase().includes(trigger.toLowerCase())) ||
    /(^|\s)@claude\b/i.test(text);
  const claudeNote =
    !callsClaude || claudeQuery.isPending
      ? null
      : claudeReady
        ? ('willAnswer' as const)
        : claude
          ? ('wontAnswerHere' as const)
          : ('wontAnswer' as const);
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

  /** Replaces the "@query" being typed with a mention (e.g. "@ana" or Claude's trigger phrase). */
  const insertMention = (token: string) => {
    if (!mention || !area.current) return;
    const caret = area.current.selectionStart;
    const next = `${text.slice(0, mention.start)}${token} ${text.slice(caret)}`;
    setText(next);
    setMention(null);
    const pos = mention.start + token.length + 1;
    requestAnimationFrame(() => {
      area.current?.setSelectionRange(pos, pos);
      area.current?.focus();
    });
  };

  const pick = (choice: Suggestion) => {
    if (choice.kind === 'person') insertMention(`@${choice.person.login}`);
    // Claude can be picked even when it won't answer: the note below says so.
    else insertMention(trigger);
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
              const choice = suggestions[active];
              if (choice) pick(choice);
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
          data-motion=""
          className="motion-pop-in absolute left-0 right-0 top-full z-20 mt-1 rounded-lg border border-rule-strong bg-paper-raised py-1 shadow-sheet"
        >
          {suggestions.map((choice, i) => (
            <li
              key={choice.kind === 'person' ? choice.person.login : 'claude'}
              id={`${id}-person-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => {
                e.preventDefault();
                pick(choice);
              }}
              onMouseEnter={() => {
                setActive(i);
              }}
              className={`mx-1 flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1 text-ui ${i === active ? 'bg-paper-sunken' : ''}`}
            >
              {choice.kind === 'person' ? (
                <>
                  {choice.person.avatarUrl && (
                    <img
                      src={choice.person.avatarUrl}
                      alt=""
                      width={16}
                      height={16}
                      className="size-4 rounded-sm"
                    />
                  )}
                  {choice.person.login}
                </>
              ) : (
                <>
                  <span
                    aria-hidden="true"
                    className={`grid size-4 place-items-center rounded-sm font-serif text-micro font-semibold leading-none ${choice.ready ? 'bg-lapis text-paper' : 'bg-paper-sunken text-ink-faint'}`}
                  >
                    C
                  </span>
                  <span className={choice.ready ? 'text-ink' : 'text-ink-faint'}>
                    {t('comments.claude.name')}
                  </span>
                  <span className="ml-auto truncate text-meta text-ink-faint">
                    {choice.ready
                      ? t('comments.claude.available')
                      : claude
                        ? t('comments.claude.notHere')
                        : t('comments.claude.missing')}
                  </span>
                </>
              )}
            </li>
          ))}
        </ul>
      )}

      {claudeNote && (
        <p
          className={`mt-1 text-meta ${claudeNote === 'willAnswer' ? 'text-note' : 'text-ink-muted'}`}
        >
          {t(`comments.claude.${claudeNote}`)}{' '}
          {claudeNote !== 'willAnswer' && (
            <a
              href={CLAUDE_SETUP_URL}
              target="_blank"
              rel="noreferrer"
              className="text-lapis underline underline-offset-2"
            >
              {t('comments.claude.howTo')}
            </a>
          )}
        </p>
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
          size="sm"
          disabled={busy || !text.trim()}
          onClick={() => void submit()}
        >
          {busy ? t('comments.sending') : submitLabel}
        </Button>
      </div>
    </div>
  );
}
