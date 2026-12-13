import { useEffect, useRef, useState } from 'react';
import { usePlatform } from '../../app/platform-context';
import { useDraftList, useSession } from '../../app/queries';
import { diffHeads, versionsBetween, type HeadChanges } from '../../core/github/activity.ts';
import type { HistoryEntry, RepoRef } from '../../core/github/types.ts';

/** One piece of news: another draft got new versions, was created, or was deleted. */
export interface ActivityItem {
  id: string;
  kind: 'saved' | 'created' | 'deleted';
  /** The draft's name (branch). */
  draft: string;
  /** Its latest version by someone else; null when unknown (deleted, or rewritten history). */
  latest: HistoryEntry | null;
  /** Other new versions besides the latest. */
  more: number;
  read: boolean;
}

/** How often other drafts are checked while the page is visible. */
const CHECK_EVERY_MS = 15_000;
const MAX_ITEMS = 50;

/**
 * Versions the person has acknowledged (opened the news): only names and commit SHAs, never
 * content. News since then is rebuilt from GitHub, so reloading doesn't lose it.
 */
const storageKey = (repo: RepoRef) => `glosa:seen-heads:${repo.owner}/${repo.repo}`;

function readSeen(repo: RepoRef): Map<string, string> | null {
  try {
    const raw = localStorage.getItem(storageKey(repo));
    return raw ? new Map(Object.entries(JSON.parse(raw) as Record<string, string>)) : null;
  } catch {
    return null;
  }
}

function writeSeen(repo: RepoRef, heads: Map<string, string>) {
  try {
    localStorage.setItem(storageKey(repo), JSON.stringify(Object.fromEntries(heads)));
  } catch {
    // Without storage, news only covers this visit.
  }
}

/**
 * News about the space's other drafts: who saved what (the version's message), new drafts and
 * deleted ones. The draft open here is left out (it has its own banner), and so are your own
 * versions.
 */
export function useDraftActivity(
  repo: RepoRef,
  currentBranch: string | undefined,
  defaultBranch: string | undefined,
) {
  const { github } = usePlatform();
  const me = useSession().data?.github?.login.toLowerCase() ?? null;
  const drafts = useDraftList(repo, currentBranch !== undefined, CHECK_EVERY_MS).data;
  const [items, setItems] = useState<ActivityItem[]>([]);
  /** News that just arrived while here, for the note beside the bell (id changes each time). */
  const [arrival, setArrival] = useState<{ id: number; items: ActivityItem[] } | null>(null);
  /** What the last check saw, to tell what's new on the next one. */
  const live = useRef<Map<string, string> | null>(null);
  const { owner, repo: name } = repo;

  useEffect(() => {
    if (!drafts || currentBranch === undefined) return;
    const ref = { owner, repo: name };
    const now = new Map(drafts.map((d) => [d.name, d.head]));
    const first = live.current === null;
    // On arrival, compare with what was acknowledged last time; afterwards, with the last check.
    const before = live.current ?? readSeen(ref);
    live.current = now;
    if (before === null) {
      writeSeen(ref, now);
      return;
    }
    const known = before;
    const changes = diffHeads(known, drafts);
    let cancelled = false;
    void describe(changes).then((found) => {
      if (cancelled || found.length === 0) return;
      setItems((all) =>
        [...found, ...all.filter((i) => !found.some((f) => f.id === i.id))].slice(0, MAX_ITEMS),
      );
      // Only news that arrives while here pops up; what happened while away waits in the list.
      if (!first) setArrival((a) => ({ id: (a?.id ?? 0) + 1, items: found }));
    });
    return () => {
      cancelled = true;
    };

    async function describe(c: HeadChanges): Promise<ActivityItem[]> {
      const others = (entries: HistoryEntry[]) =>
        entries.filter((e) => me === null || e.authorLogin?.toLowerCase() !== me);
      const out: ActivityItem[] = [];
      for (const change of c.changed) {
        if (change.name === currentBranch) continue;
        let entries: HistoryEntry[] = [];
        try {
          entries = (await versionsBetween(github, ref, change.from, change.to, 10)).entries;
        } catch {
          // The draft was rewritten: say it changed, without details.
        }
        const theirs = others(entries);
        if (entries.length > 0 && theirs.length === 0) continue;
        out.push({
          id: `${change.name}@${change.to}`,
          kind: 'saved',
          draft: change.name,
          latest: theirs[0] ?? null,
          more: Math.max(0, theirs.length - 1),
          read: false,
        });
      }
      // New drafts are compared with the published version (or any draft that already existed).
      const base =
        defaultBranch && known.has(defaultBranch)
          ? defaultBranch
          : drafts?.find((d) => known.has(d.name))?.name;
      for (const created of c.created) {
        if (created.name === currentBranch) continue;
        let entry: HistoryEntry | null = null;
        if (base) {
          try {
            entry =
              others((await versionsBetween(github, ref, base, created.to, 1)).entries)[0] ?? null;
          } catch {
            entry = null;
          }
        }
        out.push({
          id: `${created.name}@${created.to}`,
          kind: 'created',
          draft: created.name,
          latest: entry,
          more: 0,
          read: false,
        });
      }
      for (const deleted of c.deleted) {
        if (deleted === currentBranch) continue;
        out.push({
          id: `${deleted}@deleted@${String(Date.now())}`,
          kind: 'deleted',
          draft: deleted,
          latest: null,
          more: 0,
          read: false,
        });
      }
      return out;
    }
    // Runs when the drafts list changes; the rest is read at that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drafts]);

  return {
    items,
    unread: items.filter((i) => !i.read).length,
    arrival,
    clearArrival: () => {
      setArrival(null);
    },
    /** The person saw the news: remember these versions as acknowledged. */
    markRead: () => {
      setItems((all) => all.map((i) => ({ ...i, read: true })));
      if (live.current) writeSeen({ owner, repo: name }, live.current);
    },
  };
}
