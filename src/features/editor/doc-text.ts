import type { Node as PMNode } from '@tiptap/pm/model';

/**
 * The document as plain text (blocks separated by "\n"), with a map back to editor positions.
 * Comment anchors are stored against this text, so they don't depend on Markdown syntax.
 */
export interface DocText {
  text: string;
  /** Editor position for a text offset. */
  posAt: (offset: number) => number;
  /** Text offset for an editor position (snapped to the nearest text). */
  offsetAt: (pos: number) => number;
}

interface Segment {
  offset: number;
  pos: number;
  length: number;
}

/** Inline atoms (images, preserved HTML) take one character, so offsets stay stable. */
const OBJECT = '￼';

export function docText(doc: PMNode): DocText {
  let text = '';
  const segments: Segment[] = [];
  let firstBlock = true;

  doc.descendants((node, pos) => {
    if (node.isTextblock) {
      if (!firstBlock) text += '\n';
      firstBlock = false;
    } else if (node.isText) {
      segments.push({ offset: text.length, pos, length: node.text?.length ?? 0 });
      text += node.text ?? '';
    } else if (node.isInline && node.isLeaf) {
      segments.push({ offset: text.length, pos, length: 1 });
      text += OBJECT;
    }
    return true;
  });

  const posAt = (offset: number): number => {
    for (const s of segments) {
      if (offset <= s.offset + s.length) return s.pos + Math.max(0, offset - s.offset);
    }
    const last = segments[segments.length - 1];
    return last ? last.pos + last.length : 0;
  };

  const offsetAt = (pos: number): number => {
    let best = 0;
    for (const s of segments) {
      if (pos < s.pos) return s.offset;
      best = s.offset + Math.min(pos - s.pos, s.length);
      if (pos <= s.pos + s.length) return best;
    }
    return best;
  };

  return { text, posAt, offsetAt };
}
