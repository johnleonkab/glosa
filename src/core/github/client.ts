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
  const octokit = new Octokit({ userAgent: 'glosa' });
  octokit.hook.before('request', async (options) => {
    options.headers.authorization = `Bearer ${await getToken()}`;
  });
  return octokit;
}
