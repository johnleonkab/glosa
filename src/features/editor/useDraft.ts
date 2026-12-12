import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { usePlatform } from '../../app/platform-context';
import { queryKeys } from '../../app/queries';
import type { DraftLocation, LocalDraft } from '../../core/drafts/drafts.ts';

export type DraftStatus = 'clean' | 'dirty' | 'stored';

const STORE_DELAY_MS = 400;

/**
 * Keeps unsaved changes on this device. Every edit is written to local storage shortly after
 * typing stops, so closing the tab never loses work. Saving a version clears the draft.
 */
export function useDraft(
  loc: DraftLocation,
  original: string | undefined,
  fileSha: string | undefined,
) {
  const { drafts } = usePlatform();
  const queryClient = useQueryClient();
  // Tells the file tree and tabs which files have unsaved changes.
  const refreshDraftList = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.drafts(loc, loc.branch) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryClient, loc.owner, loc.repo, loc.branch]);
  const [loaded, setLoaded] = useState<{ key: string; draft: LocalDraft | null } | null>(null);
  const [text, setText] = useState<string | null>(null);
  const [status, setStatus] = useState<DraftStatus>('clean');
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const key = `${loc.owner}/${loc.repo}@${loc.branch}:${loc.path}`;

  useEffect(() => {
    let cancelled = false;
    void drafts.get(loc).then((stored) => {
      if (cancelled) return;
      // A draft identical to the saved file holds no changes (e.g. one left behind by an
      // older version of Glosa right after saving). Drop it instead of reporting a conflict.
      const draft = stored && stored.text === original ? null : stored;
      if (stored && !draft) void drafts.discard(loc).then(refreshDraftList);
      setLoaded({ key, draft: draft ?? null });
      setText(draft?.text ?? null);
      setStatus(draft ? 'stored' : 'clean');
    });
    return () => {
      cancelled = true;
      clearTimeout(timer.current);
    };
    // loc is identified by key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, drafts]);

  const update = useCallback(
    (next: string) => {
      setText(next);
      clearTimeout(timer.current);
      if (next === original) {
        setStatus('clean');
        void drafts.discard(loc).then(refreshDraftList);
        return;
      }
      setStatus('dirty');
      timer.current = setTimeout(() => {
        void drafts
          .put(loc, { text: next, baseSha: fileSha ?? null, updatedAt: Date.now() })
          .then(() => {
            setStatus((s) => (s === 'dirty' ? 'stored' : s));
            refreshDraftList();
          });
      }, STORE_DELAY_MS);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key, original, fileSha, drafts, refreshDraftList],
  );

  const clear = useCallback(async () => {
    clearTimeout(timer.current);
    await drafts.discard(loc);
    setText(null);
    setStatus('clean');
    refreshDraftList();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, drafts, refreshDraftList]);

  const ready = loaded?.key === key;
  const draft = ready ? loaded.draft : null;
  return {
    ready,
    /** Current text: the draft when there is one, otherwise the saved file. */
    text: text ?? original,
    /** The version the draft was based on. Differs from fileSha when someone saved meanwhile. */
    baseSha: draft?.baseSha ?? fileSha ?? null,
    stale: draft !== null && fileSha !== undefined && draft.baseSha !== fileSha,
    status,
    update,
    clear,
  };
}
