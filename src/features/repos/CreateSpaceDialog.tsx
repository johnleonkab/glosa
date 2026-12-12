import { usePostHog } from '@posthog/react';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { usePlatform } from '../../app/platform-context';
import { queryKeys, useInstallations, useSession } from '../../app/queries';
import {
  createRepository,
  listAccessibleRepos,
  type AppInstallation,
} from '../../core/github/api.ts';
import { repoNameFrom } from '../../core/github/repo-name.ts';
import type { RepoSummary } from '../../core/github/types.ts';
import { Button } from '../../ui/Button';
import { buttonClass } from '../../ui/button-class';
import { Notice } from '../../ui/Notice';

type Step =
  | { kind: 'form'; error: 'exists' | 'failed' | 'forbidden' | null }
  | { kind: 'creating' }
  /** Created, but the app can't see it yet ("only selected repositories" installations). */
  | { kind: 'needsAccess'; repo: RepoSummary; installation: AppInstallation | undefined };

const statusOf = (error: unknown) =>
  typeof error === 'object' && error !== null && 'status' in error ? error.status : null;

function installationSettingsUrl(inst: AppInstallation): string {
  return inst.kind === 'organization'
    ? `https://github.com/organizations/${inst.account}/settings/installations/${inst.id}`
    : `https://github.com/settings/installations/${inst.id}`;
}

/** Creates a new space: a GitHub repository with a README, ready to write in. */
export function CreateSpaceDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const posthog = usePostHog();
  const { github } = usePlatform();
  const me = useSession().data?.github?.login;
  const installations = useInstallations(open).data ?? [];
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [owner, setOwner] = useState('');
  const [isPrivate, setIsPrivate] = useState(true);
  const [step, setStep] = useState<Step>({ kind: 'form', error: null });

  const name = repoNameFrom(title);
  const defaultOwner =
    installations.find((i) => i.kind === 'user' && i.account === me)?.account ??
    installations[0]?.account ??
    '';
  const selectedOwner = owner === '' ? defaultOwner : owner;
  const installation = installations.find((i) => i.account === selectedOwner);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setTitle('');
      setDescription('');
      setOwner('');
      setIsPrivate(true);
      setStep({ kind: 'form', error: null });
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  /** Waits until the new space shows up among the repositories Glosa can open. */
  const waitForAccess = async (repo: RepoSummary): Promise<boolean> => {
    for (let attempt = 0; attempt < 5; attempt++) {
      const repos = await listAccessibleRepos(github);
      if (repos.some((r) => r.id === repo.id)) {
        queryClient.setQueryData(queryKeys.repos, repos);
        return true;
      }
      await new Promise((resolve) => setTimeout(resolve, 600 * (attempt + 1)));
    }
    return false;
  };

  const openSpace = (repo: RepoSummary) => {
    onClose();
    void navigate(`/${repo.owner}/${repo.repo}`);
  };

  const create = async () => {
    if (!name || !installation) return;
    setStep({ kind: 'creating' });
    try {
      const repo = await createRepository(github, {
        owner: installation.account,
        ownerKind: installation.kind,
        name,
        description: description.trim(),
        private: isPrivate,
      });
      posthog.capture('space_created', {
        is_private: isPrivate,
        owner_kind: installation.kind,
        has_description: description.trim() !== '',
      });
      if (await waitForAccess(repo)) openSpace(repo);
      else setStep({ kind: 'needsAccess', repo, installation });
    } catch (error) {
      const status = statusOf(error);
      setStep({
        kind: 'form',
        error:
          status === 422 ? 'exists' : status === 403 || status === 404 ? 'forbidden' : 'failed',
      });
    }
  };

  // Plan B when Glosa may not create repositories: GitHub's own form, prefilled.
  const githubNewUrl = `https://github.com/new?${new URLSearchParams({
    name,
    description: description.trim(),
    visibility: isPrivate ? 'private' : 'public',
    owner: selectedOwner,
  }).toString()}`;

  const busy = step.kind === 'creating';

  return (
    <dialog
      ref={ref}
      aria-labelledby={`${id}-title`}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
      className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-lg border border-rule-strong bg-paper-raised p-0 text-ink shadow-sheet backdrop:bg-ink/30"
    >
      {step.kind === 'needsAccess' ? (
        <div className="p-6">
          <h2 id={`${id}-title`} className="font-serif text-lede font-medium">
            {t('spaces.needsAccessTitle')}
          </h2>
          <p className="mt-2 text-ink-muted">
            {t('spaces.needsAccessBody', { name: step.repo.fullName })}
          </p>
          <div className="mt-6 flex flex-wrap justify-end gap-2">
            <Button variant="quiet" onClick={onClose}>
              {t('common.dismiss')}
            </Button>
            {step.installation && (
              <a
                href={installationSettingsUrl(step.installation)}
                target="_blank"
                rel="noreferrer"
                className={buttonClass('outline')}
              >
                {t('spaces.giveAccess')}
              </a>
            )}
            <Button
              variant="primary"
              onClick={() => {
                const repo = step.repo;
                void waitForAccess(repo).then((ok) => {
                  if (ok) openSpace(repo);
                });
              }}
            >
              {t('spaces.checkAgain')}
            </Button>
          </div>
        </div>
      ) : (
        <form
          className="p-6"
          onSubmit={(e) => {
            e.preventDefault();
            void create();
          }}
        >
          <h2 id={`${id}-title`} className="font-serif text-lede font-medium">
            {t('spaces.newTitle')}
          </h2>
          <p className="mt-1 text-ink-muted">{t('spaces.newBody')}</p>

          <label className="mt-5 block font-medium" htmlFor={`${id}-name`}>
            {t('spaces.name')}
          </label>
          <input
            id={`${id}-name`}
            value={title}
            maxLength={100}
            required
            disabled={busy}
            aria-describedby={`${id}-slug`}
            onChange={(e) => {
              setTitle(e.target.value);
              setStep({ kind: 'form', error: null });
            }}
            // eslint-disable-next-line jsx-a11y/no-autofocus -- first field of a modal dialog
            autoFocus
            className="mt-2 h-10 w-full rounded-sm border border-rule-strong bg-paper px-3 text-ui"
          />
          <p id={`${id}-slug`} className="mt-1.5 font-mono text-meta text-ink-faint">
            {name ? `${selectedOwner}/${name}` : t('spaces.nameHint')}
          </p>

          <label className="mt-4 block font-medium" htmlFor={`${id}-desc`}>
            {t('spaces.description')}{' '}
            <span className="font-normal text-ink-faint">{t('spaces.optional')}</span>
          </label>
          <input
            id={`${id}-desc`}
            value={description}
            maxLength={350}
            disabled={busy}
            onChange={(e) => {
              setDescription(e.target.value);
            }}
            className="mt-2 h-10 w-full rounded-sm border border-rule-strong bg-paper px-3 text-ui"
          />

          {installations.length > 1 && (
            <>
              <label className="mt-4 block font-medium" htmlFor={`${id}-owner`}>
                {t('spaces.owner')}
              </label>
              <select
                id={`${id}-owner`}
                value={selectedOwner}
                disabled={busy}
                onChange={(e) => {
                  setOwner(e.target.value);
                }}
                className="mt-2 h-10 w-full rounded-sm border border-rule-strong bg-paper px-2 text-ui"
              >
                {installations.map((inst) => (
                  <option key={inst.id} value={inst.account}>
                    {inst.account}
                    {inst.kind === 'user' ? ` (${t('spaces.personal')})` : ''}
                  </option>
                ))}
              </select>
            </>
          )}

          <fieldset className="mt-4" disabled={busy}>
            <legend className="font-medium">{t('spaces.visibility')}</legend>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {[
                { value: true, label: t('spaces.private'), hint: t('spaces.privateHint') },
                { value: false, label: t('spaces.public'), hint: t('spaces.publicHint') },
              ].map((option) => (
                <label
                  key={String(option.value)}
                  className="grid cursor-pointer grid-cols-[auto_1fr] gap-x-2 rounded-md border border-rule p-3 has-[:checked]:border-ink has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-lapis"
                >
                  <input
                    type="radio"
                    name={`${id}-visibility`}
                    checked={isPrivate === option.value}
                    onChange={() => {
                      setIsPrivate(option.value);
                    }}
                    className="mt-1 accent-ink"
                  />
                  <span className="text-ui font-medium">{option.label}</span>
                  <span className="col-start-2 text-meta text-ink-muted">{option.hint}</span>
                </label>
              ))}
            </div>
          </fieldset>

          {step.kind === 'form' && step.error && (
            <div className="mt-4">
              <Notice tone="change">
                {step.error === 'exists'
                  ? t('spaces.exists', { name: `${selectedOwner}/${name}` })
                  : step.error === 'forbidden'
                    ? t('spaces.forbidden')
                    : t('spaces.failed')}
              </Notice>
              {step.error === 'forbidden' && (
                <a
                  href={githubNewUrl}
                  target="_blank"
                  rel="noreferrer"
                  className={buttonClass('outline', 'mt-3')}
                >
                  {t('spaces.createOnGitHub')}
                </a>
              )}
            </div>
          )}

          {installations.length === 0 && (
            <div className="mt-4">
              <Notice>{t('spaces.noInstallation')}</Notice>
            </div>
          )}

          <div className="mt-6 flex justify-end gap-2">
            <Button variant="quiet" onClick={onClose} disabled={busy}>
              {t('save.cancel')}
            </Button>
            <Button variant="primary" type="submit" disabled={busy || !name || !installation}>
              {busy ? t('spaces.creating') : t('spaces.create')}
            </Button>
          </div>
        </form>
      )}
    </dialog>
  );
}
