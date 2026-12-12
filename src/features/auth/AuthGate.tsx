import { useQueryClient } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryKeys, useSession } from '../../app/queries';
import { GitHubAuthError } from '../../core/auth/types.ts';
import { Button } from '../../ui/Button';
import { Loading } from '../../ui/Loading';
import { Notice } from '../../ui/Notice';
import { ConnectGitHubScreen } from './ConnectGitHubScreen';
import { SignInScreen } from './SignInScreen';

/** Renders children only when the person is signed in and has GitHub connected. */
export function AuthGate({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const session = useSession();
  const expired = useGitHubExpired();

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
  if (!google && !github) return <SignInScreen />;
  if (!github || expired) {
    const name = google?.name ?? google?.email ?? github?.login ?? '';
    return <ConnectGitHubScreen name={name} expired={expired} />;
  }
  return children;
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
