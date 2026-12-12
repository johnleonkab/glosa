import { useState } from 'react';
import type { TextAnchor } from '../../core/comments/anchor.ts';

export const threadId = (number: number) => `t${number}`;
export const pendingId = (id: string) => `p${id}`;

/** UI state shared by the editor (highlights, selection) and the comments column. */
export interface CommentsUi {
  /** A new comment being written; quote null means "about the whole document". */
  composing: { quote: TextAnchor | null } | null;
  setComposing: (value: { quote: TextAnchor | null } | null) => void;
  /** The open conversation: "t123" for a thread, "p<uuid>" for a pending comment. */
  active: string | null;
  setActive: (id: string | null) => void;
  /** Where each comment's quote is in the current text (null: the text no longer exists). */
  positions: Record<string, number | null>;
  setPositions: (positions: Record<string, number | null>) => void;
}

export function useCommentsUi(): CommentsUi {
  const [composing, setComposing] = useState<CommentsUi['composing']>(null);
  const [active, setActive] = useState<string | null>(null);
  const [positions, setPositions] = useState<Record<string, number | null>>({});
  return { composing, setComposing, active, setActive, positions, setPositions };
}
