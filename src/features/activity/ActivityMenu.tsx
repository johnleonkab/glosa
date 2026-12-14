import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../ui/Button';
import { BellIcon, ReviewIcon } from '../../ui/icons';
import { displayLogin } from '../comments/people';
import { relativeTime } from '../comments/time';
import type { ActivityItem } from './useDraftActivity';

interface ActivityMenuProps {
  items: ActivityItem[];
  unread: number;
  /** News that just arrived (its id changes each time), for the note beside the bell. */
  arrival: { id: number; items: ActivityItem[] } | null;
  onArrivalShown: () => void;
  /** A draft's name as people read it. */
  nameOf: (draft: string) => string;
  onReview: (draft: string) => void;
  onOpen: (draft: string) => void;
  onSeen: () => void;
}

/** How long the note beside the bell stays (it waits while the pointer or focus is on it). */
const NOTE_MS = 6000;

const whoOf = (item: ActivityItem, someone: string) =>
  item.latest
    ? item.latest.authorLogin
      ? displayLogin(item.latest.authorLogin)
      : item.latest.authorName
    : someone;

/** "Amanda saved changes in «Plan»". */
function useSentence() {
  const { t } = useTranslation();
  return (item: ActivityItem, nameOf: (d: string) => string) => {
    const name = whoOf(item, t('activity.someone'));
    const draft = nameOf(item.draft);
    return item.kind === 'saved'
      ? t('activity.saved', { name, draft })
      : item.kind === 'created'
        ? t('activity.created', { name, draft })
        : t('activity.deleted', { draft });
  };
}

function Entry(props: {
  item: ActivityItem;
  /** Unseen when the panel opened: shown as fresh ink that dries. */
  fresh: boolean;
  nameOf: (d: string) => string;
  onReview: (draft: string) => void;
  onOpen: (draft: string) => void;
}) {
  const { item, fresh, nameOf, onReview, onOpen } = props;
  const { t, i18n } = useTranslation();
  const sentence = useSentence();
  return (
    <div
      data-motion={fresh ? '' : undefined}
      className={`flex gap-2.5 rounded-sm px-2 py-2.5 ${fresh ? 'motion-ink-dry' : ''}`}
    >
      {item.latest?.avatarUrl ? (
        <img
          src={item.latest.avatarUrl}
          alt=""
          width={20}
          height={20}
          className="mt-0.5 size-5 rounded-sm"
        />
      ) : (
        <span aria-hidden="true" className="mt-0.5 size-5 shrink-0 rounded-sm border border-rule" />
      )}
      <div className="min-w-0 flex-1">
        <p className="text-ui text-ink">
          {fresh && <span className="sr-only">{t('activity.new')}: </span>}
          {sentence(item, nameOf)}
        </p>
        {item.latest?.title && (
          <p className="mt-0.5 break-words font-serif text-ui text-ink-muted">
            «{item.latest.title}»
          </p>
        )}
        <p className="mt-0.5 text-meta text-ink-faint">
          {item.latest?.date ? relativeTime(item.latest.date, i18n.language) : null}
          {item.more > 0 && (
            <>
              {item.latest?.date ? ' · ' : ''}
              {t('activity.more', { count: item.more })}
            </>
          )}
        </p>
        {item.kind !== 'deleted' && (
          <div className="mt-1 flex gap-1">
            <Button
              variant="outline"
              size="xs"
              onClick={() => {
                onReview(item.draft);
              }}
            >
              <ReviewIcon width={14} height={14} />
              {t('drafts.review')}
            </Button>
            <Button
              variant="quiet"
              size="xs"
              onClick={() => {
                onOpen(item.draft);
              }}
            >
              {t('drafts.open')}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * The note beside the bell when news arrives: who, which draft and the version's message, set
 * like a margin note (blue rule on the left). It reveals from the bell, stays a few seconds,
 * and fades. Clicking it reviews the changes. Screen readers hear the full sentence.
 */
function ArrivalNote(props: {
  arrival: { id: number; items: ActivityItem[] } | null;
  nameOf: (d: string) => string;
  onReview: (draft: string) => void;
  onDone: () => void;
}) {
  const { arrival, nameOf, onReview, onDone } = props;
  const { t } = useTranslation();
  const sentence = useSentence();
  const [leaving, setLeaving] = useState(false);
  const [held, setHeld] = useState(false);
  const [shown, setShown] = useState(arrival?.id);
  if (arrival?.id !== shown) {
    setShown(arrival?.id);
    setLeaving(false);
  }

  useEffect(() => {
    if (!arrival || held || leaving) return;
    const timer = setTimeout(() => {
      setLeaving(true);
    }, NOTE_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [arrival, held, leaving]);

  const first = arrival?.items[0];
  const others = (arrival?.items.length ?? 1) - 1;

  return (
    <div role="status" aria-live="polite" className="hidden min-w-0 sm:block">
      {first && (
        <>
          <span className="sr-only">
            {sentence(first, nameOf)}
            {first.latest?.title ? `: «${first.latest.title}»` : ''}
            {others > 0 ? ` ${t('activity.andOthers', { count: others })}` : ''}
          </span>
          <button
            key={arrival.id}
            type="button"
            aria-hidden="true"
            tabIndex={-1}
            data-motion=""
            onClick={() => {
              onDone();
              if (first.kind !== 'deleted') onReview(first.draft);
            }}
            onMouseEnter={() => {
              setHeld(true);
            }}
            onMouseLeave={() => {
              setHeld(false);
            }}
            onAnimationEnd={() => {
              if (leaving) onDone();
            }}
            className={`flex max-w-[24rem] items-baseline gap-1.5 truncate border-l-2 border-lapis py-0.5 pl-2 pr-1 text-left text-meta text-ink-muted hover:text-ink ${
              leaving ? 'motion-note-out' : 'motion-note-in'
            }`}
          >
            <span className="shrink-0 font-semibold text-ink">
              {whoOf(first, t('activity.someone'))}
            </span>
            <span className="shrink-0">· {nameOf(first.draft)}</span>
            {first.latest?.title && (
              <span className="truncate font-serif">— «{first.latest.title}»</span>
            )}
            {others > 0 && (
              <span className="shrink-0 text-ink-faint">
                {t('activity.andOthers', { count: others })}
              </span>
            )}
          </button>
        </>
      )}
    </div>
  );
}

/**
 * The bell in the header: news about the space's other drafts. A note beside it announces news
 * as it arrives; the panel lists it all, with unseen news as fresh ink that dries while you read.
 */
export function ActivityMenu(props: ActivityMenuProps) {
  const { items, unread, arrival, onArrivalShown, nameOf, onReview, onOpen, onSeen } = props;
  const { t } = useTranslation();
  const [phase, setPhase] = useState<'closed' | 'open' | 'closing'>('closed');
  /** News that was unseen when the panel opened. */
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set());
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const open = phase === 'open';

  const close = (refocus: boolean) => {
    setPhase((p) => (p === 'open' ? 'closing' : p));
    if (refocus) button.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) close(false);
    };
    // Escape closes it and gives focus back to the bell.
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      close(true);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  // If the closing animation can't run, don't leave the panel half-closed.
  useEffect(() => {
    if (phase !== 'closing') return;
    const timer = setTimeout(() => {
      setPhase('closed');
    }, 250);
    return () => {
      clearTimeout(timer);
    };
  }, [phase]);

  const act = (fn: (draft: string) => void) => (draft: string) => {
    close(false);
    fn(draft);
  };

  return (
    <div ref={root} className="relative flex items-center gap-2">
      <ArrivalNote
        arrival={open ? null : arrival}
        nameOf={nameOf}
        onReview={onReview}
        onDone={onArrivalShown}
      />
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls={`${id}-panel`}
        aria-label={unread > 0 ? t('activity.labelUnread', { count: unread }) : t('activity.title')}
        title={t('activity.title')}
        onClick={() => {
          if (open) {
            close(false);
            return;
          }
          setFresh(new Set(items.filter((i) => !i.read).map((i) => i.id)));
          if (unread > 0) onSeen();
          onArrivalShown();
          setPhase('open');
        }}
        className="relative grid size-8 shrink-0 place-items-center rounded-sm text-ink-muted transition-colors duration-100 hover:bg-paper-sunken hover:text-ink aria-expanded:bg-paper-sunken aria-expanded:text-ink"
      >
        {/* Swings once each time news arrives (a new key restarts the animation). The keys of
            the bell and the badge are prefixed: both counters rise together, and siblings that
            share a key leave a stale bell behind on every arrival. */}
        <span
          key={`bell-${String(arrival?.id ?? 0)}`}
          data-motion=""
          className={arrival ? 'motion-nudge' : ''}
          aria-hidden="true"
        >
          <BellIcon />
        </span>
        {unread > 0 && (
          <span
            key={`badge-${String(unread)}`}
            aria-hidden="true"
            data-motion=""
            className="motion-badge-in absolute right-0.5 top-0.5 grid min-w-4 place-items-center rounded-sm bg-lapis px-1 text-micro font-semibold leading-4 text-on-ink"
          >
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>
      {phase !== 'closed' && (
        <section
          id={`${id}-panel`}
          aria-label={t('activity.title')}
          data-motion=""
          onAnimationEnd={() => {
            if (phase === 'closing') setPhase('closed');
          }}
          className={`absolute right-0 top-full z-30 mt-1 max-h-[70vh] w-[min(24rem,calc(100vw-2rem))] origin-top-right overflow-y-auto rounded-lg border border-rule-strong bg-paper-raised p-2 shadow-sheet ${
            phase === 'closing' ? 'motion-pop-out' : 'motion-pop-in'
          }`}
        >
          <h2 className="mb-1 px-2 pt-1 text-meta font-semibold text-ink-muted">
            {t('activity.title')}
          </h2>
          {items.length === 0 ? (
            <p className="px-2 pb-2 text-ui text-ink-faint">{t('activity.empty')}</p>
          ) : (
            <ul className="divide-y divide-rule">
              {items.map((item) => (
                <li key={item.id}>
                  <Entry
                    item={item}
                    fresh={fresh.has(item.id)}
                    nameOf={nameOf}
                    onReview={act(onReview)}
                    onOpen={act(onOpen)}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
