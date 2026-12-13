import { useState } from 'react';
import { track } from '../../platform/web/analytics';
import { useTranslation } from 'react-i18next';
import { usePublicConfig, useSession } from '../../app/queries';
import type { TextAnchor } from '../../core/comments/anchor.ts';
import { CommentsUnavailableError, type CommentThread } from '../../core/comments/github.ts';
import type { PendingComment } from '../../core/comments/pending.ts';
import type { RepoRef } from '../../core/github/types.ts';
import { Button } from '../../ui/Button';
import { CloseIcon, ExternalIcon } from '../../ui/icons';
import { Loading } from '../../ui/Loading';
import { Notice } from '../../ui/Notice';
import { DraftLinkCard } from '../drafts/DraftLinkCard';
import { CommentText } from './CommentText';
import { Composer } from './Composer';
import { displayLogin } from './people';
import { pendingId, threadId, type CommentsUi } from './comments-ui';
import { relativeTime } from './time';
import { useCommentActions, usePendingComments, useReplies, useThreads } from './useComments';

interface CommentsPanelProps {
  id: string;
  repo: RepoRef;
  branch: string;
  path: string;
  width: number;
  ui: CommentsUi;
  /** Whether quoted text exists in the saved version (otherwise the comment waits for a save). */
  isSaved: (quote: TextAnchor) => boolean;
  onClose: () => void;
}

/** A comment or reply on its way to GitHub. Shown at once; replaced by the real one when it arrives. */
interface Outgoing {
  id: string;
  text: string;
  quote: TextAnchor | null;
  failed: boolean;
}

/** The signed-in person, shown as the author of comments still being sent. */
function Me() {
  const me = useSession().data?.github;
  if (!me) return null;
  return (
    <>
      <img src={me.avatarUrl} alt="" width={18} height={18} className="size-[18px] rounded-sm" />
      <span className="font-medium text-ink">{me.login}</span>
    </>
  );
}

/** Status line and actions for something still being sent (or that failed to send). */
function OutgoingStatus({
  item,
  onRetry,
  onDelete,
}: {
  item: Outgoing;
  onRetry: () => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  if (!item.failed) {
    return (
      <span className="text-ink-faint" role="status">
        {t('comments.sending')}
      </span>
    );
  }
  return (
    <span className="flex flex-1 flex-wrap items-center gap-2">
      <span className="text-rubric" role="alert">
        {t('comments.sendError')}
      </span>
      <span className="ml-auto flex gap-1">
        <Button variant="quiet" className="h-7 px-2" onClick={onRetry}>
          {t('common.retry')}
        </Button>
        <Button variant="quiet" className="h-7 px-2" onClick={onDelete}>
          {t('comments.delete')}
        </Button>
      </span>
    </span>
  );
}

/** Sends in the background so the comment shows at once, and keeps failures for a retry. */
function useOutgoing(send: (item: Outgoing) => Promise<void>) {
  const [items, setItems] = useState<Outgoing[]>([]);
  const remove = (id: string) => {
    setItems((all) => all.filter((i) => i.id !== id));
  };
  const start = (item: Outgoing) => {
    setItems((all) => [...all.filter((i) => i.id !== item.id), { ...item, failed: false }]);
    send(item).then(
      () => {
        remove(item.id);
      },
      () => {
        setItems((all) => all.map((i) => (i.id === item.id ? { ...i, failed: true } : i)));
      },
    );
  };
  return { items, start, remove };
}

function Quote({ text }: { text: string }) {
  return (
    <blockquote className="line-clamp-2 border-l-2 border-note pl-2 font-serif text-meta italic text-ink-muted">
      {text}
    </blockquote>
  );
}

/**
 * A document's conversations, stored as GitHub issues but shown as comments:
 * comments about the whole document first, then by their place in the text,
 * then those whose text no longer exists.
 */
export function CommentsPanel(props: CommentsPanelProps) {
  const { id, repo, branch, path, width, ui, isSaved, onClose } = props;
  const { t } = useTranslation();
  const threads = useThreads(repo);
  const pending = usePendingComments(repo, branch, path).data ?? [];
  const actions = useCommentActions(repo, branch, path);
  const config = usePublicConfig().data;
  const [showResolved, setShowResolved] = useState(false);
  const outgoing = useOutgoing(async (item) => {
    const number = await actions.create(item.text, item.quote);
    track('comment_created', { scope: item.quote ? 'selection' : 'document', is_pending: false });
    ui.setActive(threadId(number));
  });

  const mine = (threads.data ?? []).filter((th) => th.meta.path === path);
  const visible = mine.filter((th) => showResolved || !th.resolved);
  const resolvedCount = mine.filter((th) => th.resolved).length;
  const position = (th: CommentThread) => ui.positions[threadId(th.number)];

  const whole = visible.filter((th) => th.meta.quote === null);
  const placed = visible
    .filter((th) => th.meta.quote !== null && typeof position(th) === 'number')
    .sort((a, b) => (position(a) ?? 0) - (position(b) ?? 0));
  const detached = visible.filter((th) => th.meta.quote !== null && position(th) == null);

  const composingQuote = ui.composing?.quote ?? null;
  const willWait = composingQuote !== null && !isSaved(composingQuote);

  const unavailable = threads.error instanceof CommentsUnavailableError ? threads.error : null;

  return (
    <aside
      id={id}
      aria-label={t('comments.title')}
      style={{ width }}
      className="absolute inset-y-0 right-0 z-10 flex max-w-full flex-col border-l border-rule bg-paper md:static md:shrink-0 md:border-l-0"
    >
      <div className="flex h-11 shrink-0 items-center gap-2 border-b border-rule pl-4 pr-2">
        <h2 className="flex-1 text-meta font-semibold text-ink-muted">{t('comments.title')}</h2>
        <button
          type="button"
          aria-label={t('comments.close')}
          title={t('comments.close')}
          onClick={onClose}
          className="grid size-7 place-items-center rounded-sm text-ink-muted hover:bg-paper-sunken hover:text-ink"
        >
          <CloseIcon />
        </button>
      </div>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-3">
        {unavailable ? (
          <Notice tone="change">
            {unavailable.reason === 'disabled' ? (
              <>
                {t('comments.disabled')}{' '}
                <a
                  href={`https://github.com/${repo.owner}/${repo.repo}/settings`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-lapis underline underline-offset-2"
                >
                  {t('comments.openRepoSettings')}
                </a>
              </>
            ) : (
              <>
                {t('comments.forbidden')}{' '}
                {config && (
                  <a
                    href={config.githubAppInstallUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-lapis underline underline-offset-2"
                  >
                    {t('comments.reviewPermissions')}
                  </a>
                )}
              </>
            )}
          </Notice>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              {!ui.composing && (
                <Button
                  variant="outline"
                  className="h-8 px-3"
                  onClick={() => {
                    ui.setComposing({ quote: null });
                  }}
                >
                  {t('comments.commentDocument')}
                </Button>
              )}
              {resolvedCount > 0 && (
                <label className="ml-auto flex cursor-pointer items-center gap-1.5 text-meta text-ink-muted">
                  <input
                    type="checkbox"
                    checked={showResolved}
                    onChange={(e) => {
                      setShowResolved(e.target.checked);
                    }}
                    className="accent-ink"
                  />
                  {t('comments.showResolved', { count: resolvedCount })}
                </label>
              )}
            </div>

            {ui.composing && (
              <div className="rounded-md border border-note bg-paper-raised p-3">
                {composingQuote ? (
                  <Quote text={composingQuote.exact} />
                ) : (
                  <p className="text-meta text-ink-muted">{t('comments.aboutDocument')}</p>
                )}
                {willWait && (
                  <p className="mt-2 text-meta text-note">{t('comments.waitsForSave')}</p>
                )}
                <div className="mt-2">
                  <Composer
                    repo={repo}
                    focusOnMount
                    label={t('comments.newLabel')}
                    placeholder={t('comments.placeholder')}
                    submitLabel={t('comments.send')}
                    onCancel={() => {
                      ui.setComposing(null);
                    }}
                    onSubmit={async (text) => {
                      if (composingQuote && willWait) {
                        const created = await actions.addPending(text, composingQuote);
                        track('comment_created', {
                          scope: 'selection',
                          is_pending: true,
                        });
                        ui.setActive(pendingId(created));
                      } else {
                        outgoing.start({
                          id: crypto.randomUUID(),
                          text,
                          quote: composingQuote,
                          failed: false,
                        });
                      }
                      ui.setComposing(null);
                    }}
                  />
                </div>
              </div>
            )}

            {pending.map((comment) => (
              <PendingCard
                key={comment.id}
                comment={comment}
                active={ui.active === pendingId(comment.id)}
                onActivate={() => {
                  ui.setActive(pendingId(comment.id));
                }}
                onDelete={() => void actions.removePending(comment.id)}
              />
            ))}

            {outgoing.items.map((item) => (
              <article
                key={item.id}
                aria-busy={!item.failed}
                className="rounded-md border border-rule p-3 opacity-75"
              >
                {item.quote && <Quote text={item.quote.exact} />}
                <p className="mt-2 flex items-center gap-2 text-meta">
                  <Me />
                  <OutgoingStatus
                    item={item}
                    onRetry={() => {
                      outgoing.start(item);
                    }}
                    onDelete={() => {
                      outgoing.remove(item.id);
                    }}
                  />
                </p>
                <CommentText text={item.text} className="mt-1.5 text-ui text-ink" />
              </article>
            ))}

            {threads.isPending && <Loading />}
            {threads.isError && (
              <Notice
                tone="change"
                action={
                  <Button variant="quiet" onClick={() => void threads.refetch()}>
                    {t('common.retry')}
                  </Button>
                }
              >
                {t('comments.loadError')}
              </Notice>
            )}

            {threads.isSuccess &&
              visible.length === 0 &&
              pending.length === 0 &&
              outgoing.items.length === 0 &&
              !ui.composing && (
                <p className="px-1 pt-2 text-meta text-ink-faint">{t('comments.empty')}</p>
              )}

            {[...whole, ...placed].map((thread) => (
              <ThreadCard
                key={thread.number}
                repo={repo}
                branch={branch}
                path={path}
                thread={thread}
                ui={ui}
              />
            ))}

            {detached.length > 0 && (
              <div className="pt-2">
                <h3 className="mb-2 px-1 text-meta font-semibold text-ink-muted">
                  {t('comments.detached')}
                </h3>
                <div className="space-y-3">
                  {detached.map((thread) => (
                    <ThreadCard
                      key={thread.number}
                      repo={repo}
                      branch={branch}
                      path={path}
                      thread={thread}
                      ui={ui}
                    />
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </aside>
  );
}

function PendingCard(props: {
  comment: PendingComment;
  active: boolean;
  onActivate: () => void;
  onDelete: () => void;
}) {
  const { comment, active, onActivate, onDelete } = props;
  const { t, i18n } = useTranslation();
  return (
    <article
      className={`rounded-md border border-dashed p-3 ${active ? 'border-note bg-paper-raised' : 'border-rule-strong'}`}
    >
      <button type="button" onClick={onActivate} className="block w-full text-left">
        {comment.quote && <Quote text={comment.quote.exact} />}
        <p className="mt-2 flex items-center gap-2 text-meta">
          <span className="rounded-sm border border-note px-1 text-[0.6875rem] font-semibold leading-4 text-note">
            {t('comments.pending')}
          </span>
          <span className="text-ink-faint">
            {relativeTime(comment.createdAt, i18n.resolvedLanguage)}
          </span>
        </p>
        <CommentText text={comment.text} className="mt-1.5 text-ui text-ink" />
      </button>
      <p className="mt-2 text-meta text-ink-muted">{t('comments.pendingNote')}</p>
      <div className="mt-2 flex justify-end">
        <Button variant="quiet" onClick={onDelete}>
          {t('comments.delete')}
        </Button>
      </div>
    </article>
  );
}

function ThreadCard(props: {
  repo: RepoRef;
  branch: string;
  path: string;
  thread: CommentThread;
  ui: CommentsUi;
}) {
  const { repo, branch, path, thread, ui } = props;
  const { t, i18n } = useTranslation();
  const lang = i18n.resolvedLanguage;
  const active = ui.active === threadId(thread.number);
  const replies = useReplies(repo, active ? thread.number : null);
  const actions = useCommentActions(repo, branch, path);
  const [busy, setBusy] = useState(false);
  const outgoing = useOutgoing(async (item) => {
    await actions.reply(thread.number, item.text);
    track('comment_replied', { reply_count_before: thread.replyCount });
  });

  const header = (
    <>
      {thread.meta.quote && <Quote text={thread.meta.quote.exact} />}
      <p className="mt-2 flex items-center gap-2 text-meta">
        {thread.author.avatarUrl && (
          <img
            src={thread.author.avatarUrl}
            alt=""
            width={18}
            height={18}
            className="size-[18px] rounded-sm"
          />
        )}
        <span className="font-medium text-ink">{displayLogin(thread.author.login)}</span>
        <span className="text-ink-faint">{relativeTime(thread.createdAt, lang)}</span>
        {thread.resolved && (
          <span className="ml-auto rounded-sm border border-rule-strong px-1 text-[0.6875rem] font-semibold leading-4 text-ink-muted">
            {t('comments.resolved')}
          </span>
        )}
      </p>
      <CommentText
        text={thread.text}
        className={`mt-1.5 text-ui text-ink ${active ? '' : 'line-clamp-3'}`}
      />
    </>
  );

  return (
    <article
      id={`comment-${thread.number}`}
      className={[
        'rounded-md border p-3 transition-colors duration-100',
        active ? 'border-note bg-paper-raised' : 'border-rule hover:border-rule-strong',
        thread.resolved ? 'opacity-75' : '',
      ].join(' ')}
    >
      {active ? (
        header
      ) : (
        <button
          type="button"
          aria-expanded={false}
          onClick={() => {
            ui.setActive(threadId(thread.number));
          }}
          className="block w-full text-left"
        >
          {header}
          {thread.replyCount > 0 && (
            <p className="mt-2 text-meta text-ink-faint">
              {t('comments.replies', { count: thread.replyCount })}
            </p>
          )}
        </button>
      )}

      {active && (
        <div className="mt-3 space-y-3 border-t border-rule pt-3">
          {replies.isPending && thread.replyCount > 0 && <Loading />}
          {replies.data?.map((reply) => (
            <div key={reply.id}>
              <p className="flex items-center gap-2 text-meta">
                {reply.author.avatarUrl && (
                  <img
                    src={reply.author.avatarUrl}
                    alt=""
                    width={18}
                    height={18}
                    className="size-[18px] rounded-sm"
                  />
                )}
                <span className="font-medium text-ink">{displayLogin(reply.author.login)}</span>
                <span className="text-ink-faint">{relativeTime(reply.createdAt, lang)}</span>
              </p>
              <CommentText text={reply.text} className="mt-1 text-ui text-ink" />
              <DraftLinkCard repo={repo} text={reply.text} />
            </div>
          ))}
          {outgoing.items.map((item) => (
            <div key={item.id} aria-busy={!item.failed} className="opacity-75">
              <p className="flex items-center gap-2 text-meta">
                <Me />
                <OutgoingStatus
                  item={item}
                  onRetry={() => {
                    outgoing.start(item);
                  }}
                  onDelete={() => {
                    outgoing.remove(item.id);
                  }}
                />
              </p>
              <CommentText text={item.text} className="mt-1 text-ui text-ink" />
            </div>
          ))}

          {!thread.resolved && (
            <Composer
              repo={repo}
              kind="reply"
              label={t('comments.replyLabel')}
              placeholder={t('comments.replyPlaceholder')}
              submitLabel={t('comments.reply')}
              onSubmit={(text) => {
                outgoing.start({ id: crypto.randomUUID(), text, quote: null, failed: false });
                return Promise.resolve();
              }}
            />
          )}

          <div className="flex items-center gap-2">
            <a
              href={thread.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-sm text-meta text-ink-faint hover:text-lapis"
            >
              {t('comments.viewOnGitHub')}
              <ExternalIcon width={12} height={12} />
            </a>
            <Button
              variant="quiet"
              className="ml-auto"
              onClick={() => {
                ui.setActive(null);
              }}
            >
              {t('comments.collapse')}
            </Button>
            <Button
              variant="outline"
              className="h-8 px-3"
              disabled={busy}
              onClick={() => {
                setBusy(true);
                const resolving = !thread.resolved;
                void actions
                  .setResolved(thread.number, resolving)
                  .then(() => {
                    track('comment_thread_resolved', { resolved: resolving });
                  })
                  .finally(() => {
                    setBusy(false);
                  });
              }}
            >
              {thread.resolved ? t('comments.reopen') : t('comments.resolve')}
            </Button>
          </div>
        </div>
      )}
    </article>
  );
}
