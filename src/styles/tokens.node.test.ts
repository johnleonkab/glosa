import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Runs under Node (see tsconfig.node.json): it checks the stylesheet's source text.
const css = readFileSync(new URL('./tokens.css', import.meta.url), 'utf8');

function varsIn(block: string): string[] {
  return [...block.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => `${m[1] ?? ''}:${m[2] ?? ''}`);
}

describe('theme tokens', () => {
  it('lists the same dark variables for the system theme and the chosen dark theme', () => {
    const system = /:root:not\(\[data-theme='light'\]\) \{([^}]*)\}/.exec(css)?.[1] ?? '';
    const chosen = /:root\[data-theme='dark'\] \{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(varsIn(system).length).toBeGreaterThan(10);
    expect(varsIn(system)).toEqual(varsIn(chosen));
  });

  it('defines every light variable in dark too', () => {
    const light = /^:root \{([^}]*)\}/m.exec(css)?.[1] ?? '';
    const dark = /:root\[data-theme='dark'\] \{([^}]*)\}/.exec(css)?.[1] ?? '';
    const names = (block: string) =>
      varsIn(block)
        .map((v) => v.split(':')[0])
        .sort();
    expect(names(dark)).toEqual(names(light));
  });
});
