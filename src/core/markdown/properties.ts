import { parseDocument } from 'yaml';

/**
 * Reads YAML frontmatter as "properties" (name + value) to show people instead of raw YAML.
 * Read-only: editing goes through frontmatter.ts, which keeps the YAML text as it was.
 */

export type PropertyValue =
  | { kind: 'empty' }
  | { kind: 'text'; value: string }
  | { kind: 'url'; value: string }
  | { kind: 'date'; value: string; hasTime: boolean }
  | { kind: 'number'; value: number }
  | { kind: 'boolean'; value: boolean }
  | { kind: 'list'; items: PropertyValue[] }
  | { kind: 'object'; entries: Property[] };

export interface Property {
  key: string;
  value: PropertyValue;
}

export type FrontmatterProperties =
  | { status: 'ok'; properties: Property[]; data: Record<string, unknown> }
  /** YAML that doesn't parse, or isn't a list of name: value pairs. */
  | { status: 'invalid'; message: string }
  /** TOML (+++) frontmatter: shown as text only. */
  | { status: 'unsupported' };

/** Nesting deeper than this is shown as text, to keep the panel readable. */
const MAX_DEPTH = 4;
const ISO_DATE =
  /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function toPropertyValue(value: unknown, depth = 0): PropertyValue {
  if (value === null || value === undefined || value === '') return { kind: 'empty' };
  if (typeof value === 'boolean') return { kind: 'boolean', value };
  if (typeof value === 'number' || typeof value === 'bigint') {
    return { kind: 'number', value: Number(value) };
  }
  if (value instanceof Date) {
    return { kind: 'date', value: value.toISOString(), hasTime: true };
  }
  if (typeof value === 'string') {
    if (ISO_DATE.test(value) && !Number.isNaN(Date.parse(value))) {
      return { kind: 'date', value, hasTime: value.length > 10 };
    }
    if (/^https?:\/\/\S+$/i.test(value)) return { kind: 'url', value };
    return { kind: 'text', value };
  }
  if (depth >= MAX_DEPTH) return { kind: 'text', value: JSON.stringify(value) };
  if (Array.isArray(value)) {
    return { kind: 'list', items: value.map((item) => toPropertyValue(item, depth + 1)) };
  }
  if (isRecord(value)) {
    return {
      kind: 'object',
      entries: Object.entries(value).map(([key, v]) => ({
        key,
        value: toPropertyValue(v, depth + 1),
      })),
    };
  }
  return { kind: 'text', value: typeof value === 'object' ? JSON.stringify(value) : typeof value };
}

/** Strips the --- / +++ delimiter lines and returns the inner text. */
function innerText(frontmatter: string): { format: 'yaml' | 'toml'; text: string } {
  const lines = frontmatter.replace(/\r\n/g, '\n').trimEnd().split('\n');
  const format = lines[0]?.trim().startsWith('+++') ? 'toml' : 'yaml';
  return { format, text: lines.slice(1, -1).join('\n') };
}

export function readFrontmatterProperties(frontmatter: string | null): FrontmatterProperties {
  if (frontmatter === null) return { status: 'ok', properties: [], data: {} };
  const { format, text } = innerText(frontmatter);
  if (format === 'toml') return { status: 'unsupported' };
  if (text.trim() === '') return { status: 'ok', properties: [], data: {} };

  const doc = parseDocument(text, { schema: 'core', prettyErrors: true });
  const firstError = doc.errors[0];
  if (firstError) return { status: 'invalid', message: firstError.message };

  let data: unknown;
  try {
    // A low alias limit protects against "billion laughs" style documents.
    data = doc.toJS({ maxAliasCount: 50 });
  } catch (error) {
    return { status: 'invalid', message: error instanceof Error ? error.message : String(error) };
  }
  if (data === null) return { status: 'ok', properties: [], data: {} };
  if (!isRecord(data))
    return { status: 'invalid', message: 'Frontmatter is not a set of properties.' };

  return {
    status: 'ok',
    data,
    properties: Object.entries(data).map(([key, value]) => ({
      key,
      value: toPropertyValue(value),
    })),
  };
}
