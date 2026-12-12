import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { queryKeys, useBranchHead } from '../../app/queries';
import type { RepoRef } from '../../core/github/types.ts';

/**
 * Notices versions saved outside this tab (someone else, Claude, github.com) within seconds.
 * The tree refresh gives open documents their new file versions; each editor then updates
 * itself, or combines the new version with its unsaved changes.
 */
export function useWatchBranch(ref: RepoRef, branch: string | undefined) {
  const queryClient = useQueryClient();
  const head = useBranchHead(ref, branch).data;
  const seen = useRef<string | null | undefined>(undefined);
  const { owner, repo } = ref;

  useEffect(() => {
    if (head === undefined || branch === undefined) return;
    const previous = seen.current;
    seen.current = head;
    if (previous === undefined || previous === head) return;
    const r = { owner, repo };
    void queryClient.invalidateQueries({ queryKey: queryKeys.tree(r, branch) });
    void queryClient.invalidateQueries({ queryKey: ['history', owner, repo, branch] });
  }, [head, branch, owner, repo, queryClient]);
}
