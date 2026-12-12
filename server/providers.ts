import * as oidc from 'openid-client';
import type { ServerConfig } from './config.ts';

export interface Providers {
  github: oidc.Configuration;
  /** Resolved lazily: Google discovery needs a network call. */
  google: (() => Promise<oidc.Configuration>) | null;
}

export function createProviders(config: ServerConfig): Providers {
  // GitHub user-to-server tokens for a GitHub App use plain OAuth 2.0 (not OIDC).
  // Values copied from GitHub's RFC 8414 metadata, kept static to avoid a startup request:
  // https://github.com/.well-known/oauth-authorization-server/login/oauth
  // GitHub sends `iss` in the callback (RFC 9207), so it is required and checked.
  const github = new oidc.Configuration(
    {
      issuer: 'https://github.com/login/oauth',
      authorization_endpoint: 'https://github.com/login/oauth/authorize',
      token_endpoint: 'https://github.com/login/oauth/access_token',
      authorization_response_iss_parameter_supported: true,
      code_challenge_methods_supported: ['S256'],
    },
    config.github.clientId,
    config.github.clientSecret,
  );

  let googlePromise: Promise<oidc.Configuration> | null = null;
  const google = config.google
    ? () => {
        const { clientId, clientSecret } = config.google ?? { clientId: '', clientSecret: '' };
        googlePromise ??= oidc
          .discovery(new URL('https://accounts.google.com'), clientId, clientSecret)
          .catch((error: unknown) => {
            googlePromise = null;
            throw error;
          });
        return googlePromise;
      }
    : null;

  return { github, google };
}
