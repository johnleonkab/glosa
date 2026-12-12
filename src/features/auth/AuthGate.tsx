import { useQueryClient } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryKeys, useSession } from '../../app/queries';
import { GitHubAuthError, type SessionInfo } from '../../core/auth/types.ts';
import { Button } from '../../ui/Button';
import { Loading } from '../../ui/Loading';
import { Notice } from '../../ui/Notice';
import { identify, resetIdentity } from '../../platform/web/analytics';
import { ConnectGitHubScreen } from './ConnectGitHubScreen';
import { Landing } from '../landing/Landing';

/** Renders children only when the person is signed in and has GitHub connected. */
export function AuthGate({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const session = useSession();
  const expired = useGitHubExpired();
  useIdentifyUser(session.data);

  if (session.isPending) {
    return (
      <div className="p-12">
        <Loading />
      </div>
    );
  }
  if (session.isError) {
    return (
      <div className="max-w-md p-12">
        <Notice
          tone="change"
          action={
            <Button variant="quiet" onClick={() => void session.refetch()}>
              {t('common.retry')}
            </Button>
          }
        >
          {t('auth.error')}
        </Notice>
      </div>
    );
  }

  const { google, github } = session.data;
  if (!google && !github) return <Landing />;
  if (!github || expired) {
    const name = google?.name ?? google?.email ?? github?.login ?? '';
    return <ConnectGitHubScreen name={name} expired={expired} />;
  }
  return children;
}

/**
 * Tells PostHog who the signed-in person is. The distinct id is the stable GitHub account id
 * (the account the app needs to work), with the public login. No email or real name is sent.
 * Signing out resets identity in the auth provider; this also resets if the session loses GitHub.
 */
function useIdentifyUser(session: SessionInfo | undefined) {
  const identifiedId = useRef<string | null>(null);
  const github = session?.github;
  const githubId = github ? String(github.id) : null;
  const login = github?.login;
  const hasSession = session !== undefined;
  const hasAccount = Boolean(session?.github ?? session?.google);

  useEffect(() => {
    if (!hasSession) return;
    if (githubId) {
      if (identifiedId.current === githubId) return;
      identify(githubId, login ? { github_login: login } : {});
      identifiedId.current = githubId;
    } else if (identifiedId.current && !hasAccount) {
      resetIdentity();
      identifiedId.current = null;
    }
  }, [hasSession, githubId, login, hasAccount]);
}

/** Watches queries for a GitHub token that can no longer be refreshed. */
function useGitHubExpired(): boolean {
  const client = useQueryClient();
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    return client.getQueryCache().subscribe((event) => {
      const error: unknown = event.query.state.error;
      if (error instanceof GitHubAuthError) {
        setExpired(true);
        void client.invalidateQueries({ queryKey: queryKeys.session });
      }
    });
  }, [client]);
  return expired;
}
