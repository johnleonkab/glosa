import { describe, expect, it } from 'vitest';
import type { GitHubClient } from './client.ts';
import { collectChanges, movements } from './recap.ts';

const NONE = '0'.repeat(40);
const FROM = Date.parse('2026-01-10T00:00:00Z');

const step = (ref: string, before: string, after: string, timestamp: string, login = 'ana') => ({
  ref: `refs/heads/${ref}`,
  before,
  after,
  timestamp,
  actor: { login },
});

describe('movements', () => {
  it('goes back to the version each draft had before the range', () => {
    expect(
      movements(
        [
          step('main', 'b', 'c', '2026-01-12T00:00:00Z'),
          step('main', 'a', 'b', '2026-01-11T00:00:00Z'),
          step('main', 'z', 'a', '2026-01-09T00:00:00Z'),
        ],
        FROM,
      ),
    ).toEqual([{ branch: 'main', before: 'a', byBot: false }]);
  });

  it('marks new drafts, leaves deleted ones out and tells bots apart', () => {
    expect(
      movements(
        [
          step('gone', 'b', NONE, '2026-01-12T00:00:00Z'),
          step('gone', 'a', 'b', '2026-01-11T00:00:00Z'),
          step('new', 'x', 'y', '2026-01-11T00:00:00Z'),
          step('new', NONE, 'x', '2026-01-11T00:00:00Z'),
          step('deps', NONE, 'x', '2026-01-11T00:00:00Z', 'dependabot[bot]'),
        ],
        FROM,
      ),
    ).toEqual([
      { branch: 'new', before: null, byBot: false },
      { branch: 'deps', before: null, byBot: true },
    ]);
  });
});

const commit = (sha: string, message: string, date: string) => ({
  sha,
  html_url: `https://github.com/o/r/commit/${sha}`,
  commit: { message, author: { name: 'Ana', date }, committer: { date } },
  author: { login: 'ana', avatar_url: '' },
  parents: [{ sha: `${sha}-parent` }],
});
const file = (filename: string) => ({
  filename,
  status: 'modified',
  additions: 1,
  deletions: 0,
  patch: '+x',
});

/** A GitHub client that answers comparisons from a table and fails with a 404 otherwise. */
function fakeGitHub(answers: {
  activity: ReturnType<typeof step>[];
  pulls?: object[];
  compare?: Record<string, { commits: ReturnType<typeof commit>[]; files: object[] }>;
  commits?: ReturnType<typeof commit>[];
}) {
  const notFound = () => Promise.reject(Object.assign(new Error('Not Found'), { status: 404 }));
  const request = (route: string, params: { basehead?: string }) => {
    if (route.endsWith('/pulls')) return Promise.resolve({ data: answers.pulls ?? [] });
    if (route.endsWith('/commits')) return Promise.resolve({ data: answers.commits ?? [] });
    const found = answers.compare?.[params.basehead ?? ''];
    return found
      ? Promise.resolve({ data: { ...found, total_commits: found.commits.length } })
      : notFound();
  };
  const paginate = {
    async *iterator() {
      yield await Promise.resolve({ data: answers.activity });
    },
  };
  return { request, paginate } as unknown as GitHubClient;
}
const REPO = { owner: 'o', repo: 'r' };

describe('collectChanges', () => {
  it('joins the published version, drafts and proposals, each version once', async () => {
    const shared = commit('s1', 'Prices\n\nNew table', '2026-01-11T00:00:00Z');
    const gh = fakeGitHub({
      activity: [
        step('plan', 'p0', 'p1', '2026-01-12T00:00:00Z'),
        step('main', 'm0', 's1', '2026-01-11T00:00:00Z'),
      ],
      compare: {
        'm0...main': { commits: [shared], files: [file('prices.md')] },
        'main...plan': {
          commits: [
            commit('old', 'Before the range', '2026-01-02T00:00:00Z'),
            shared,
            commit('p1', 'Plan', '2026-01-12T00:00:00Z'),
          ],
          files: [file('plan.md')],
        },
      },
      pulls: [
        {
          number: 12,
          title: 'Publish plan',
          body: null,
          state: 'open',
          merged_at: null,
          user: { login: 'ana' },
          created_at: '2026-01-12T00:00:00Z',
          updated_at: '2026-01-12T00:00:00Z',
          head: { ref: 'plan' },
          html_url: 'https://github.com/o/r/pull/12',
        },
        { number: 3, updated_at: '2026-01-01T00:00:00Z' },
      ],
    });
    const changes = await collectChanges(gh, REPO, 'main', FROM);
    expect(changes.versions.map((v) => [v.id, v.sha, v.draft])).toEqual([
      ['V1', 'p1', 'plan'],
      ['V2', 's1', null],
    ]);
    expect(changes.versions[1]).toMatchObject({ title: 'Prices', body: 'New table' });
    expect(changes.proposals).toMatchObject([{ id: 'P12', state: 'open', body: '' }]);
    expect(changes.diffs.map((d) => [d.path, d.draft])).toEqual([
      ['prices.md', null],
      ['plan.md', 'plan'],
    ]);
  });

  it('falls back to dates when the version it started from is gone', async () => {
    const gh = fakeGitHub({
      activity: [step('main', 'rewritten', 'c2', '2026-01-11T00:00:00Z')],
      commits: [
        commit('c2', 'Two', '2026-01-11T00:00:00Z'),
        commit('c1', 'One', '2026-01-10T12:00:00Z'),
      ],
      compare: { 'c1-parent...main': { commits: [], files: [file('a.md')] } },
    });
    const changes = await collectChanges(gh, REPO, 'main', FROM);
    expect(changes.versions.map((v) => v.sha)).toEqual(['c2', 'c1']);
    expect(changes.diffs.map((d) => d.path)).toEqual(['a.md']);
  });

  it('is empty when nothing changed', async () => {
    expect(await collectChanges(fakeGitHub({ activity: [] }), REPO, 'main', FROM)).toEqual({
      versions: [],
      moreVersions: 0,
      proposals: [],
      diffs: [],
      moreDrafts: 0,
    });
  });
});
