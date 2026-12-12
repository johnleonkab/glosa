import { describe, expect, it } from 'vitest';
import { repoNameFrom } from './repo-name.ts';

describe('repoNameFrom', () => {
  it('turns a human name into a valid repository name', () => {
    expect(repoNameFrom('Plan de producto 2026')).toBe('plan-de-producto-2026');
    expect(repoNameFrom('  Diseño & Señales!! ')).toBe('diseno-senales');
    expect(repoNameFrom('notes.v2_draft')).toBe('notes.v2_draft');
    expect(repoNameFrom('...')).toBe('');
    expect(repoNameFrom('a'.repeat(150))).toHaveLength(100);
  });
});
