import { describe, expect, it } from 'vitest';
import enCommon from './locales/en/common.json';
import enGlossary from './locales/en/glossary.json';
import esCommon from './locales/es/common.json';
import esGlossary from './locales/es/glossary.json';

function keyPaths(obj: object, prefix = ''): string[] {
  return Object.entries(obj).flatMap(([k, v]) =>
    typeof v === 'object' && v !== null
      ? keyPaths(v as object, `${prefix}${k}.`)
      : [`${prefix}${k}`],
  );
}

describe('locales', () => {
  it('every locale has exactly the same keys', () => {
    expect(keyPaths(enCommon).sort()).toEqual(keyPaths(esCommon).sort());
    expect(keyPaths(enGlossary).sort()).toEqual(keyPaths(esGlossary).sort());
  });

  it('UI strings never hardcode Git jargon', () => {
    const jargon = /\b(commit|branch|pull request|merge|rama|fusionar)\b/i;
    for (const [path, value] of [...flat(esCommon), ...flat(enCommon)]) {
      expect(jargon.test(value), `${path}: "${value}"`).toBe(false);
    }
  });
});

function flat(obj: object, prefix = ''): [string, string][] {
  return Object.entries(obj).flatMap(([k, v]): [string, string][] =>
    typeof v === 'object' && v !== null
      ? flat(v as object, `${prefix}${k}.`)
      : [[`${prefix}${k}`, String(v)]],
  );
}
