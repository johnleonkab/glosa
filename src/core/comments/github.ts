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

interface IssueData {
  number: number;
  body?: string | null | undefined;
  user: { login: string; avatar_url: string } | null;
  state: string;
  created_at: string;
  updated_at: string;
  comments: number;
  html_url: string;
}

/** A Glosa thread from an issue, or null when the issue isn't one of Glosa's comments. */
function toThread(issue: IssueData): CommentThread | null {
  const parsed = parseIssueBody(issue.body ?? '');
  if (!parsed) return null;
  return {
    number: issue.number,
    meta: parsed.meta,
    text: parsed.text,
    author: person(issue.user),
    resolved: issue.state === 'closed',
    createdAt: issue.created_at,
    updatedAt: issue.updated_at,
    replyCount: issue.comments,
    url: issue.html_url,
  };
}

function toReply(c: {
  id: number | bigint;
  body?: string | null | undefined;
  user: { login: string; avatar_url: string } | null;
  created_at: string;
  html_url: string;
}): CommentReply {
  return {
    id: Number(c.id),
    text: c.body ?? '',
    author: person(c.user),
    createdAt: c.created_at,
    url: c.html_url,
  };
}

/** Every comment thread in the repository (open and resolved). */
export async function listThreads(gh: GitHubClient, ref: RepoRef): Promise<CommentThread[]> {
  try {
    const issues = await gh.paginate('GET /repos/{owner}/{repo}/issues', {
      ...ref,
      labels: COMMENT_LABEL,
      state: 'all',
      per_page: 100,
    });
    return issues.flatMap((issue) => {
      if (issue.pull_request) return [];
      const thread = toThread(issue);
      return thread ? [thread] : [];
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
    return comments.map(toReply);
  } catch (error) {
    return translate(error);
  }
}

export async function createThread(
  gh: GitHubClient,
  ref: RepoRef,
  params: { meta: ThreadMeta; text: string; title: string; link?: { label: string; url: string } },
): Promise<CommentThread> {
  try {
    const { data } = await gh.request('POST /repos/{owner}/{repo}/issues', {
      ...ref,
      title: params.title,
      body: buildIssueBody(params),
      labels: [COMMENT_LABEL],
    });
    const thread = toThread(data);
    if (!thread) throw new Error('GitHub did not return the new comment.');
    return thread;
  } catch (error) {
    return translate(error);
  }
}

export async function replyToThread(
  gh: GitHubClient,
  ref: RepoRef,
  number: number,
  text: string,
): Promise<CommentReply> {
  try {
    const { data } = await gh.request('POST /repos/{owner}/{repo}/issues/{issue_number}/comments', {
      ...ref,
      issue_number: number,
      body: text.trim(),
    });
    return toReply(data);
  } catch (error) {
    return translate(error);
  }
}

/** Resolving closes the issue; reopening brings the conversation back. */
export async function setThreadResolved(
  gh: GitHubClient,
  ref: RepoRef,
  number: number,
  resolved: boolean,
): Promise<CommentThread | null> {
  try {
    const { data } = await gh.request('PATCH /repos/{owner}/{repo}/issues/{issue_number}', {
      ...ref,
      issue_number: number,
      state: resolved ? 'closed' : 'open',
      state_reason: resolved ? 'completed' : 'reopened',
    });
    return toThread(data);
  } catch (error) {
    return translate(error);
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
