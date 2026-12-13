import { describe, expect, it } from 'vitest';
import { fuzzyMatch, fuzzyMatchPath } from './search.ts';

describe('fuzzyMatch', () => {
  it('matches in order, ignoring case and accents', () => {
    expect(fuzzyMatch('rvs', 'Revisión')?.indices).toEqual([0, 2, 4]);
    expect(fuzzyMatch('revision', 'Revisión')).not.toBeNull();
    expect(fuzzyMatch('xyz', 'Revisión')).toBeNull();
  });

  it('prefers substrings, then word starts, over scattered letters', () => {
    const substring = fuzzyMatch('plan', 'el plan')?.score ?? 0;
    const starts = fuzzyMatch('np', 'nuevo plan')?.score ?? 0;
    const scattered = fuzzyMatch('np', 'unopen')?.score ?? 0;
    expect(substring).toBeGreaterThan(starts);
    expect(starts).toBeGreaterThan(scattered);
  });

  it('matches everything with an empty query', () => {
    expect(fuzzyMatch('  ', 'anything')).toEqual({ score: 0, indices: [] });
  });
});

describe('fuzzyMatchPath', () => {
  it('ranks a match in the file name above one in the folders', () => {
    const inName = fuzzyMatchPath('plan', 'docs/plan.md');
    const inFolder = fuzzyMatchPath('plan', 'planning/notes.md');
    expect(inName?.indices).toEqual([5, 6, 7, 8]);
    expect(inName?.score ?? 0).toBeGreaterThan(inFolder?.score ?? 0);
  });
});
