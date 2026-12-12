import type { GitHubClient } from '../github/client.ts';
import type { RepoRef } from '../github/types.ts';
import {
  COMMENT_LABEL,
  buildIssueBody,
  parseIssueBody,
  withPath,
  type ThreadMeta,
} from './format.ts';

export interface Person {
  login: string;
  avatarUrl: string | null;
}

export interface CommentThread {
  number: number;
  meta: ThreadMeta;
  /** The first comment's text (without Glosa's hidden data). */
  text: string;
  author: Person;
  resolved: boolean;
  createdAt: string;
  updatedAt: string;
  replyCount: number;
  url: string;
}

export interface CommentReply {
  id: number;
  text: string;
  author: Person;
  createdAt: string;
  url: string;
}

/** The repository has Issues turned off, so comments can't be stored. */
export class CommentsUnavailableError extends Error {
  readonly reason: 'disabled' | 'forbidden';
  constructor(reason: CommentsUnavailableError['reason']) {
    super(`Comments unavailable: ${reason}`);
    this.name = 'CommentsUnavailableError';
    this.reason = reason;
  }
}

function translate(error: unknown): never {
  const status =
    typeof error === 'object' && error !== null && 'status' in error ? error.status : null;
  if (status === 410) throw new CommentsUnavailableError('disabled');
  if (status === 403) throw new CommentsUnavailableError('forbidden');
  throw error;
}

const person = (user: { login: string; avatar_url: string } | null | undefined): Person => ({
  login: user?.login ?? '',
  avatarUrl: user?.avatar_url ?? null,
});

/** Every comment thread in the repository (open and resolved). */
export async function listThreads(gh: GitHubClient, ref: RepoRef): Promise<CommentThread[]> {
  try {
    const issues = await gh.paginate('GET /repos/{owner}/{repo}/issues', {
      ...ref,
      labels: COMMENT_LABEL,
      state: 'all',
      per_page: 100,
    });
    return issues.flatMap((issue): CommentThread[] => {
      if (issue.pull_request) return [];
      const parsed = parseIssueBody(issue.body ?? '');
      if (!parsed) return [];
      return [
        {
          number: issue.number,
          meta: parsed.meta,
          text: parsed.text,
          author: person(issue.user),
          resolved: issue.state === 'closed',
          createdAt: issue.created_at,
          updatedAt: issue.updated_at,
          replyCount: issue.comments,
          url: issue.html_url,
        },
      ];
    });
  } catch (error) {
    return translate(error);
  }
}

export async function listReplies(
  gh: GitHubClient,
  ref: RepoRef,
  number: number,
): Promise<CommentReply[]> {
  try {
    const comments = await gh.paginate('GET /repos/{owner}/{repo}/issues/{issue_number}/comments', {
      ...ref,
      issue_number: number,
      per_page: 100,
    });
    return comments.map((c) => ({
      id: Number(c.id),
      text: c.body ?? '',
      author: person(c.user),
      createdAt: c.created_at,
      url: c.html_url,
    }));
  } catch (error) {
    return translate(error);
  }
}

export async function createThread(
  gh: GitHubClient,
  ref: RepoRef,
  params: { meta: ThreadMeta; text: string; title: string; link?: { label: string; url: string } },
): Promise<number> {
  try {
    const { data } = await gh.request('POST /repos/{owner}/{repo}/issues', {
      ...ref,
      title: params.title,
      body: buildIssueBody(params),
      labels: [COMMENT_LABEL],
    });
    return data.number;
  } catch (error) {
    return translate(error);
  }
}

export async function replyToThread(
  gh: GitHubClient,
  ref: RepoRef,
  number: number,
  text: string,
): Promise<void> {
  try {
    await gh.request('POST /repos/{owner}/{repo}/issues/{issue_number}/comments', {
      ...ref,
      issue_number: number,
      body: text.trim(),
    });
  } catch (error) {
    translate(error);
  }
}

/** Resolving closes the issue; reopening brings the conversation back. */
export async function setThreadResolved(
  gh: GitHubClient,
  ref: RepoRef,
  number: number,
  resolved: boolean,
): Promise<void> {
  try {
    await gh.request('PATCH /repos/{owner}/{repo}/issues/{issue_number}', {
      ...ref,
      issue_number: number,
      state: resolved ? 'closed' : 'open',
      state_reason: resolved ? 'completed' : 'reopened',
    });
  } catch (error) {
    translate(error);
  }
}

/** Points open threads at a renamed document (or at documents inside a renamed folder). */
export async function moveThreads(
  gh: GitHubClient,
  ref: RepoRef,
  threads: CommentThread[],
  from: string,
  to: string,
): Promise<void> {
  const affected = threads.filter(
    (t) => !t.resolved && (t.meta.path === from || t.meta.path.startsWith(`${from}/`)),
  );
  for (const thread of affected) {
    const { data } = await gh.request('GET /repos/{owner}/{repo}/issues/{issue_number}', {
      ...ref,
      issue_number: thread.number,
    });
    await gh.request('PATCH /repos/{owner}/{repo}/issues/{issue_number}', {
      ...ref,
      issue_number: thread.number,
      body: withPath(data.body ?? '', to + thread.meta.path.slice(from.length)),
    });
  }
}

/** People who can be mentioned: everyone who can be assigned issues in the repository. */
export async function listMentionable(gh: GitHubClient, ref: RepoRef): Promise<Person[]> {
  try {
    const users = await gh.paginate('GET /repos/{owner}/{repo}/assignees', {
      ...ref,
      per_page: 100,
    });
    return users.map((u) => person(u));
  } catch (error) {
    return translate(error);
  }
}
