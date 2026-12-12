import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

export interface HighlightRange {
  id: string;
  from: number;
  to: number;
  pending: boolean;
  active: boolean;
}

export const commentHighlightsKey = new PluginKey<DecorationSet>('glosaCommentHighlights');

/**
 * Paints commented text. Decorations are view-only: the Markdown file never changes.
 * Ranges are pushed in with `setMeta(commentHighlightsKey, ranges)`; between pushes they
 * follow edits automatically.
 */
export const CommentHighlights = Extension.create({
  name: 'commentHighlights',

  addProseMirrorPlugins() {
    return [
      new Plugin<DecorationSet>({
        key: commentHighlightsKey,
        state: {
          init: () => DecorationSet.empty,
          apply(tr, set) {
            const ranges = tr.getMeta(commentHighlightsKey) as HighlightRange[] | undefined;
            if (!ranges) return set.map(tr.mapping, tr.doc);
            return DecorationSet.create(
              tr.doc,
              ranges
                .filter((r) => r.to > r.from)
                .map((r) =>
                  Decoration.inline(r.from, r.to, {
                    class: [
                      'glosa-comment',
                      r.pending ? 'glosa-comment-pending' : '',
                      r.active ? 'glosa-comment-active' : '',
                    ].join(' '),
                    'data-comment': r.id,
                  }),
                ),
            );
          },
        },
        props: {
          decorations(state) {
            return commentHighlightsKey.getState(state);
          },
        },
      }),
    ];
  },
});
