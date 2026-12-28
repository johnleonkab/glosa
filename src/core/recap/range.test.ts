import { describe, expect, it } from 'vitest';
import { MAX_RECAP_MS, parseVisit, recapRange, touchVisit, VISIT_GAP_MS } from './range.ts';

const NOW = Date.UTC(2026, 0, 20, 12);
const HOUR = 60 * 60 * 1000;

describe('touchVisit', () => {
  it('has no previous visit the first time', () => {
    expect(touchVisit(null, NOW)).toEqual({ since: null, lastActive: NOW });
  });

  it('keeps the same visit when reloading or pausing for a while', () => {
    const visit = { since: NOW - 48 * HOUR, lastActive: NOW - VISIT_GAP_MS };
    expect(touchVisit(visit, NOW)).toEqual({ since: NOW - 48 * HOUR, lastActive: NOW });
  });

  it('starts a new visit after being away, counting from when the last one ended', () => {
    const visit = { since: NOW - 48 * HOUR, lastActive: NOW - 5 * HOUR };
    expect(touchVisit(visit, NOW)).toEqual({ since: NOW - 5 * HOUR, lastActive: NOW });
  });
});

describe('parseVisit', () => {
  it('reads what was stored and ignores anything else', () => {
    expect(parseVisit(JSON.stringify({ since: 1, lastActive: 2 }))).toEqual({
      since: 1,
      lastActive: 2,
    });
    expect(parseVisit(JSON.stringify({ since: null, lastActive: 2 }))?.since).toBeNull();
    for (const raw of [null, '', 'nope', 'null', '{}', '{"lastActive":"x"}']) {
      expect(parseVisit(raw)).toBeNull();
    }
  });
});

describe('recapRange', () => {
  it('starts at the last visit', () => {
    expect(recapRange('visit', NOW - HOUR, NOW)).toEqual({
      from: NOW - HOUR,
      to: NOW,
      reason: 'visit',
    });
  });

  it('never goes back more than a week', () => {
    const from = NOW - MAX_RECAP_MS;
    expect(recapRange('visit', NOW - 30 * 24 * HOUR, NOW)).toEqual({
      from,
      to: NOW,
      reason: 'capped',
    });
    expect(recapRange('visit', null, NOW)).toEqual({ from, to: NOW, reason: 'first' });
    expect(recapRange('week', NOW - HOUR, NOW)).toEqual({ from, to: NOW, reason: 'week' });
  });
});
