import { useEffect, useState } from 'react';
import type { RepoRef } from '../../core/github/types.ts';
import { parseVisit, touchVisit, VISIT_GAP_MS, type Visit } from '../../core/recap/range.ts';

const WRITE_EVERY_MS = 5_000;

const storageKey = (repo: RepoRef) =>
  `glosa:visit:${repo.owner.toLowerCase()}/${repo.repo.toLowerCase()}`;

function read(key: string): Visit | null {
  try {
    return parseVisit(localStorage.getItem(key));
  } catch {
    return null;
  }
}

function write(key: string, visit: Visit) {
  try {
    localStorage.setItem(key, JSON.stringify(visit));
  } catch {
    // Without storage every visit is the first one, and recaps cover the last week.
  }
}

/**
 * When the person's previous visit to this space ended (epoch ms), or null on the first one.
 * Only two times are kept, on this device. Render it with a `key` per space.
 */
export function useVisit(repo: RepoRef): number | null {
  const key = storageKey(repo);
  const [since, setSince] = useState(() => touchVisit(read(key), Date.now()).since);

  useEffect(() => {
    let written = 0;
    const touch = () => {
      const now = Date.now();
      if (now - written < WRITE_EVERY_MS) return;
      written = now;
      // Read again every time: other tabs of the same space are the same visit.
      const visit = touchVisit(read(key), now);
      write(key, visit);
      setSince(visit.since);
    };
    // Leaving the page extends the visit, unless it had been forgotten open for a while.
    const onVisibility = () => {
      if (document.visibilityState === 'visible') return;
      const visit = read(key);
      const now = Date.now();
      if (visit && now - visit.lastActive <= VISIT_GAP_MS) write(key, touchVisit(visit, now));
    };
    touch();
    const events = ['pointerdown', 'keydown', 'wheel'] as const;
    for (const e of events) window.addEventListener(e, touch, { capture: true, passive: true });
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      for (const e of events) window.removeEventListener(e, touch, { capture: true });
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [key]);

  return since;
}
