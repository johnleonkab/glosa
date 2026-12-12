import Image, { type ImageOptions } from '@tiptap/extension-image';
import type { Node as PMNode } from '@tiptap/pm/model';
import { isRepoRelative } from '../../core/paths.ts';

export interface RepoImageOptions extends ImageOptions {
  /** Resolves repository paths (e.g. "assets/a.png") to a displayable URL. Null when unknown. */
  resolveSrc: ((src: string) => Promise<string | null>) | null;
  /** Shown when a repository image can't be found. */
  missingLabel: string;
}

const text = (node: PMNode, name: string): string => {
  const value: unknown = node.attrs[name];
  return typeof value === 'string' ? value : '';
};

/**
 * Image node that can show images stored in the repository itself. Private repositories
 * can't be read with a plain URL, so relative paths are resolved through the GitHub API.
 * The Markdown keeps the relative path unchanged.
 */
export const RepoImage = Image.extend<RepoImageOptions>({
  addOptions() {
    return {
      ...(this.parent?.() as ImageOptions),
      resolveSrc: null,
      missingLabel: '',
    };
  },

  addNodeView() {
    const { resolveSrc, missingLabel } = this.options;
    return ({ node }) => {
      const dom = document.createElement('span');
      dom.className = 'glosa-image';
      const img = document.createElement('img');
      const caption = document.createElement('span');
      caption.className = 'glosa-image-missing';
      dom.append(img, caption);

      let shown: string | null = null;
      const apply = (n: PMNode) => {
        const src = text(n, 'src');
        img.alt = text(n, 'alt');
        if (text(n, 'title')) img.title = text(n, 'title');
        if (src === shown) return;
        shown = src;
        caption.textContent = '';
        dom.removeAttribute('data-missing');

        if (resolveSrc && isRepoRelative(src)) {
          img.removeAttribute('src');
          dom.dataset.loading = 'true';
          void resolveSrc(src)
            .catch(() => null)
            .then((url) => {
              if (shown !== src) return;
              delete dom.dataset.loading;
              if (url) {
                img.src = url;
              } else {
                dom.dataset.missing = 'true';
                caption.textContent = `${missingLabel} ${src}`;
              }
            });
        } else {
          img.src = src;
        }
      };
      apply(node);

      return {
        dom,
        update: (updated) => {
          if (updated.type !== node.type) return false;
          apply(updated);
          return true;
        },
      };
    };
  },
});
