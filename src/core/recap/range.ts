/**
 * The stretch of time a recap covers: since the person's last visit to the space, and never more
 * than a week back. Visits are only times, kept on the device.
 */

export const MAX_RECAP_MS = 7 * 24 * 60 * 60 * 1000;

/** Away for longer than this, coming back is a new visit (reloading the page is not). */
export const VISIT_GAP_MS = 30 * 60 * 1000;

export interface Visit {
  /** When the previous visit ended (epoch ms). Null on the first visit from this device. */
  since: number | null;
  /** The last sign of life in the current visit. */
  lastActive: number;
}

/** The visit after a sign of life at `now`: the same one, or a new one after being away. */
export function touchVisit(previous: Visit | null, now: number): Visit {
  if (!previous) return { since: null, lastActive: now };
  const away = now - previous.lastActive > VISIT_GAP_MS;
  return { since: away ? previous.lastActive : previous.since, lastActive: now };
}

/** Reads a stored visit, ignoring anything that isn't one. */
export function parseVisit(raw: string | null): Visit | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as { since?: unknown; lastActive?: unknown } | null;
    if (typeof value?.lastActive !== 'number') return null;
    return {
      since: typeof value.since === 'number' ? value.since : null,
      lastActive: value.lastActive,
    };
  } catch {
    return null;
  }
}

export interface RecapRange {
  from: number;
  to: number;
  /**
   * Why it starts there: the last visit, a week because the last visit is older ('capped') or
   * unknown ('first'), or a week because the person asked for it.
   */
  reason: 'visit' | 'capped' | 'first' | 'week';
}

export function recapRange(mode: 'visit' | 'week', since: number | null, now: number): RecapRange {
  const weekAgo = now - MAX_RECAP_MS;
  if (mode === 'week') return { from: weekAgo, to: now, reason: 'week' };
  if (since === null) return { from: weekAgo, to: now, reason: 'first' };
  if (since < weekAgo) return { from: weekAgo, to: now, reason: 'capped' };
  return { from: since, to: now, reason: 'visit' };
}
