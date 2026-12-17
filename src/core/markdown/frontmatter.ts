import { isMap, isScalar, parseDocument, Document, YAMLMap } from 'yaml';

/**
 * Edits YAML frontmatter in place: only the touched properties change; comments, order, quotes
 * and the rest of the text stay as they were. Paths are lists of property names (nested groups).
 */

export type PropPath = readonly string[];

export type FrontmatterEdit =
  /** Creates or replaces a value (missing groups on the way are created). */
  | { kind: 'set'; path: PropPath; value: unknown }
  /** Renames a property where it stands, keeping its value. */
  | { kind: 'rename'; path: PropPath; to: string }
  | { kind: 'delete'; path: PropPath }
  /** Replaces the whole YAML text (the "Edit YAML" view). */
  | { kind: 'replace'; yaml: string };

export class FrontmatterError extends Error {
  readonly reason: 'invalid' | 'unsupported' | 'exists';
  constructor(reason: FrontmatterError['reason'], message?: string) {
    super(message ?? `Frontmatter not editable: ${reason}`);
    this.name = 'FrontmatterError';
    this.reason = reason;
  }
}

interface Opened {
  doc: Document;
  eol: '\n' | '\r\n';
  /** Line breaks between the closing --- and the body. */
  gap: string;
}

function open(frontmatter: string | null): Opened {
  if (frontmatter === null) {
    return { doc: new Document(new YAMLMap()), eol: '\n', gap: '\n\n' };
  }
  const eol = frontmatter.includes('\r\n') ? '\r\n' : '\n';
  const text = frontmatter.replace(/\r\n/g, '\n');
  if (text.startsWith('+++')) throw new FrontmatterError('unsupported');
  const match = /^---[ \t]*\n([\s\S]*?\n)?---[ \t]*(\n*)$/.exec(text);
  if (!match) throw new FrontmatterError('invalid');
  const doc: Document = parseDocument(match[1] ?? '', { schema: 'core' });
  if (doc.errors.length > 0) throw new FrontmatterError('invalid', doc.errors[0]?.message);
  doc.contents ??= new YAMLMap();
  if (!isMap(doc.contents)) throw new FrontmatterError('invalid');
  return { doc, eol, gap: (match[2] ?? '').replace(/\n/g, eol) || eol };
}

/** Line endings and the gap before the body, kept when the YAML is rewritten. */
function shape(frontmatter: string): { eol: '\n' | '\r\n'; gap: string } {
  const eol = frontmatter.includes('\r\n') ? '\r\n' : '\n';
  if (frontmatter.startsWith('+++')) throw new FrontmatterError('unsupported');
  const gap = /---[ \t]*((?:\r?\n)*)$/.exec(frontmatter)?.[1] ?? '';
  return { eol, gap: gap || eol };
}

/** The group a path's last name lives in, created (or turned from empty into a group) if needed. */
function parentMap(doc: Document, path: PropPath): YAMLMap {
  let map = doc.contents as YAMLMap;
  for (const key of path.slice(0, -1)) {
    const next = map.get(key, true);
    if (isMap(next)) {
      map = next;
    } else {
      const created = new YAMLMap();
      map.set(key, created);
      map = created;
    }
  }
  return map;
}

function findPair(map: YAMLMap, key: string) {
  return map.items.find((pair) => (isScalar(pair.key) ? pair.key.value : pair.key) === key);
}

function apply(doc: Document, edit: FrontmatterEdit) {
  switch (edit.kind) {
    case 'set': {
      const key = edit.path.at(-1);
      if (key === undefined) return;
      parentMap(doc, edit.path).set(key, doc.createNode(edit.value));
      return;
    }
    case 'rename': {
      const key = edit.path.at(-1);
      if (key === undefined || key === edit.to) return;
      const map = parentMap(doc, edit.path);
      if (findPair(map, edit.to)) throw new FrontmatterError('exists');
      const pair = findPair(map, key);
      if (!pair) return;
      if (isScalar(pair.key)) pair.key.value = edit.to;
      else pair.key = doc.createNode(edit.to);
      return;
    }
    case 'delete':
      doc.deleteIn(edit.path);
      return;
    case 'replace': {
      const next = parseDocument(edit.yaml, { schema: 'core' });
      if (next.errors.length > 0) throw new FrontmatterError('invalid', next.errors[0]?.message);
      if (next.contents !== null && !isMap(next.contents)) throw new FrontmatterError('invalid');
      doc.contents = next.contents ?? new YAMLMap();
      doc.commentBefore = next.commentBefore;
      doc.comment = next.comment;
      return;
    }
  }
}

/**
 * The frontmatter block after the edits, or null when no properties are left (the block goes).
 * Throws FrontmatterError when the YAML can't be edited safely.
 */
export function editFrontmatter(
  frontmatter: string | null,
  edits: readonly FrontmatterEdit[],
): string | null {
  // Rewriting the whole YAML also repairs a block that doesn't parse.
  const opened =
    edits.length === 1 && edits[0]?.kind === 'replace' && frontmatter !== null
      ? { ...open(null), ...shape(frontmatter) }
      : open(frontmatter);
  const { doc, eol, gap } = opened;
  for (const edit of edits) apply(doc, edit);
  const map = doc.contents as YAMLMap;
  if (map.items.length === 0 && !doc.commentBefore && !doc.comment) return null;
  const yaml = doc
    .toString({ lineWidth: 0, nullStr: '', flowCollectionPadding: false })
    .replace(/\n/g, eol);
  return `---${eol}${yaml}---${gap}`;
}

/** The YAML inside the block, for the "Edit YAML" view. */
export function frontmatterYaml(frontmatter: string | null): string {
  if (frontmatter === null) return '';
  const match = /^---[ \t]*\r?\n([\s\S]*?\r?\n)?---/.exec(frontmatter);
  return (match?.[1] ?? '').replace(/\r\n/g, '\n');
}
