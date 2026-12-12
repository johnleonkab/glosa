import { parse } from 'yaml';
import { getFile } from './api.ts';
import type { GitHubClient } from './client.ts';
import type { RepoRef } from './types.ts';

/**
 * Claude in a repository means a GitHub Actions workflow that runs `anthropics/claude-code-action`.
 * It answers when its trigger phrase (`@claude` by default) appears in a new issue or a comment,
 * which is exactly what Glosa's conversations are.
 */
export interface ClaudeSetup {
  /** What to write to call Claude, e.g. "@claude". */
  trigger: string;
  /** The workflow file, to link to. */
  workflow: string;
  /** Answers when a new conversation mentions it (issue opened). */
  newThreads: boolean;
  /** Answers when a reply mentions it (issue comment created). */
  replies: boolean;
}

const ACTION = 'anthropics/claude-code-action';
const DEFAULT_TRIGGER = '@claude';

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Whether the workflow runs on this event, and (when it lists types) for this type. */
function listens(on: unknown, event: string, type: string): boolean {
  if (typeof on === 'string') return on === event;
  if (Array.isArray(on)) return on.includes(event);
  if (!isObj(on) || !(event in on)) return false;
  const config = on[event];
  if (!isObj(config) || config.types === undefined) return true;
  const types = config.types;
  return Array.isArray(types) ? types.includes(type) : types === type;
}

/** Reads one workflow file. Null when it doesn't run Claude (or can't be read). */
export function readClaudeWorkflow(path: string, source: string): ClaudeSetup | null {
  let doc: unknown;
  try {
    doc = parse(source);
  } catch {
    return null;
  }
  if (!isObj(doc) || !isObj(doc.jobs)) return null;

  for (const job of Object.values(doc.jobs)) {
    if (!isObj(job) || !Array.isArray(job.steps)) continue;
    for (const step of job.steps) {
      if (!isObj(step) || typeof step.uses !== 'string' || !step.uses.startsWith(ACTION)) continue;
      const inputs = isObj(step.with) ? step.with : {};
      const phrase = inputs.trigger_phrase;
      return {
        trigger:
          typeof phrase === 'string' && phrase.trim() !== '' ? phrase.trim() : DEFAULT_TRIGGER,
        workflow: path,
        newThreads: listens(doc.on, 'issues', 'opened'),
        replies: listens(doc.on, 'issue_comment', 'created'),
      };
    }
  }
  return null;
}

/**
 * Looks for Claude in the repository's workflows (on the default branch, which is where GitHub
 * reads them for issue events). Null when there is none. Reading workflows only needs read
 * access to contents.
 */
export async function detectClaude(gh: GitHubClient, ref: RepoRef): Promise<ClaudeSetup | null> {
  let entries: unknown;
  try {
    ({ data: entries } = await gh.request('GET /repos/{owner}/{repo}/contents/{path}', {
      ...ref,
      path: '.github/workflows',
    }));
  } catch {
    return null;
  }
  if (!Array.isArray(entries)) return null;

  const files = entries.filter(
    (e): e is { path: string; sha: string; type: string } =>
      isObj(e) &&
      e.type === 'file' &&
      typeof e.path === 'string' &&
      typeof e.sha === 'string' &&
      /\.ya?ml$/.test(e.path),
  );
  let found: ClaudeSetup | null = null;
  for (const file of files) {
    const content = await getFile(gh, ref, file.path, file.sha).catch(() => null);
    if (content?.kind !== 'text') continue;
    const setup = readClaudeWorkflow(file.path, content.text);
    if (!setup) continue;
    // Prefer a workflow that answers conversations over one that only reviews, say, proposals.
    if (setup.newThreads || setup.replies) return setup;
    found ??= setup;
  }
  return found;
}
