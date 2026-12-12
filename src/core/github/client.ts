import { Octokit as Core } from '@octokit/core';
import { paginateRest } from '@octokit/plugin-paginate-rest';

/**
 * Core Octokit plus pagination only. Calls use typed route strings
 * (gh.request('GET /repos/{owner}/{repo}', ...)), which keeps the bundle small.
 */
const Octokit = Core.plugin(paginateRest);

export type GitHubClient = InstanceType<typeof Octokit>;

/**
 * Builds an Octokit client that asks for a fresh token before every request,
 * so expired tokens are refreshed transparently by the AuthProvider.
 */
export function createGitHubClient(getToken: () => Promise<string>): GitHubClient {
  const octokit = new Octokit({
    userAgent: 'glosa',
    request: {
      // GitHub sends `Cache-Control: max-age=60`, so browsers would reuse a stale file list for a
      // minute after every change. "no-cache" revalidates with the ETag instead: unchanged data
      // comes back as a cheap 304 (not counted against the rate limit), changes show at once.
      fetch: (input: RequestInfo | URL, init?: RequestInit) =>
        fetch(input, { ...init, cache: 'no-cache' }),
    },
  });
  octokit.hook.before('request', async (options) => {
    options.headers.authorization = `Bearer ${await getToken()}`;
  });
  return octokit;
}
