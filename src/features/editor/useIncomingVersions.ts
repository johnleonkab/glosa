import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { usePlatform } from '../../app/platform-context';
import { queryKeys } from '../../app/queries';
import { getFile, listFileHistory } from '../../core/github/api.ts';
import type { FileContent, RepoRef, TreeFile } from '../../core/github/types.ts';
import { mergeDocument } from '../../core/markdown/merge.ts';
import { normalizeMarkdown } from './markdown';
import type { useDraft } from './useDraft';

/** What happened when a version saved elsewhere reached this open document. */
export type Incoming =
  | { kind: 'none' }
  /** No unsaved changes here: the editor now shows the new version. */
  | { kind: 'updated'; by: string | null }
  /** Unsaved changes here were combined with the new version on their own. */
  | { kind: 'combined'; by: string | null }
  /** Both changed the same parts: the person chooses what to keep. */
  | { kind: 'choices'; by: string | null; base: string; theirs: string; sha: string };

type Draft = ReturnType<typeof useDraft>;

/**
 * Brings versions saved elsewhere (other people, Claude, github.com) into an open document.
 * Without unsaved changes it just shows the new version. With unsaved changes it combines both
 * (three-way, line by line) and only asks when the same lines changed on both sides.
 */
export function useIncomingVersions(params: {
  repo: RepoRef;
  branch: string;
  file: TreeFile;
  /** The new saved version, as the editor would write it. */
  baseline: string;
  draft: Draft;
  /** Versions saved from this tab, which are not news. */
  ownSaves: RefObject<Set<string>>;
}) {
  const { repo, branch, file, baseline, draft, ownSaves } = params;
  const { github } = usePlatform();
  const queryClient = useQueryClient();
  const [incoming, setIncoming] = useState<Incoming>({ kind: 'none' });
  const shown = useRef(file.sha);

  const whoSaved = async (): Promise<string | null> => {
    try {
      const page = await listFileHistory(github, repo, {
        path: file.path,
        branch,
        page: 1,
        perPage: 1,
      });
      const latest = page.entries[0];
      return latest ? latest.authorName || latest.authorLogin : null;
    } catch {
      return null;
    }
  };

  const savedText = async (sha: string): Promise<string> => {
    try {
      const content = await queryClient.query<FileContent>({
        queryKey: queryKeys.blob(repo, sha),
        queryFn: () => getFile(github, repo, file.path, sha),
        staleTime: Infinity,
      });
      return content.kind === 'text' ? normalizeMarkdown(content.text) : '';
    } catch {
      return '';
    }
  };

  // A new version with no unsaved changes here: the editor already shows it; say who saved it.
  useEffect(() => {
    const previous = shown.current;
    shown.current = file.sha;
    if (previous === file.sha || ownSaves.current.has(file.sha)) return;
    if (draft.status !== 'clean') return;
    let cancelled = false;
    void whoSaved().then((by) => {
      if (!cancelled) setIncoming({ kind: 'updated', by });
    });
    return () => {
      cancelled = true;
    };
    // Runs when the saved version changes; the rest is read at that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file.sha]);

  // Unsaved changes based on an older version: combine, or ask.
  const staleKey = draft.ready && draft.stale ? `${draft.baseSha ?? ''}>${file.sha}` : null;
  useEffect(() => {
    if (staleKey === null) return;
    const run = { cancelled: false };
    const sha = file.sha;
    const mine = draft.text ?? baseline;
    void (async () => {
      const base = draft.baseSha ? await savedText(draft.baseSha) : '';
      const outcome = mergeDocument(base, mine, baseline);
      const by = await whoSaved();
      if (run.cancelled) return;
      if (outcome.kind === 'combined') {
        await draft.rebase(outcome.text, sha);
        setIncoming({ kind: 'combined', by });
      } else {
        setIncoming({ kind: 'choices', by, base, theirs: baseline, sha });
      }
    })();
    return () => {
      run.cancelled = true;
    };
    // Runs once per (draft base → new version) pair.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [staleKey]);

  return {
    incoming,
    dismiss: () => {
      setIncoming({ kind: 'none' });
    },
  };
}
