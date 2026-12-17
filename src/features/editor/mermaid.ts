import CodeBlock, { type CodeBlockOptions } from '@tiptap/extension-code-block';
import type { Node as PMNode } from '@tiptap/pm/model';

/*
 * Code blocks written as ```mermaid can be seen as a diagram or as their code.
 * The Markdown never changes: this is only how the block is shown in the editor.
 *
 * Mermaid's SVG is shown through an <img>, never inserted into the page, so nothing in a
 * document can run scripts or styles here (AGENTS.md rule 7). Labels are plain SVG text
 * (no HTML labels) and use a generic font, so the image draws exactly what was measured.
 * Mermaid is large, so it loads the first time a diagram is shown.
 */

export interface MermaidLabels {
  /** Name of the switch between both views. */
  view: string;
  diagram: string;
  code: string;
  /** Alternative text for the drawn diagram. */
  alt: string;
  loading: string;
  /** Shown when the code isn't a diagram Mermaid can draw. */
  error: string;
}

export interface MermaidCodeBlockOptions extends CodeBlockOptions {
  labels: MermaidLabels | null;
}

const DEFAULT_LABELS: MermaidLabels = {
  view: 'View',
  diagram: 'Diagram',
  code: 'Code',
  alt: 'Diagram',
  loading: '…',
  error: "This diagram can't be drawn.",
};

type MermaidApi = (typeof import('mermaid'))['default'];
let loader: Promise<MermaidApi> | null = null;
const loadMermaid = (): Promise<MermaidApi> => {
  loader ??= import('mermaid').then((m) => m.default);
  return loader;
};

const isMermaid = (node: PMNode): boolean => {
  const language: unknown = node.attrs.language;
  return typeof language === 'string' && language.trim().toLowerCase() === 'mermaid';
};

function prefersDark(): boolean {
  const chosen = document.documentElement.dataset.theme;
  if (chosen === 'dark') return true;
  if (chosen === 'light') return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

let renderCount = 0;
// Mermaid keeps one global configuration, so renders run one after another.
let queue: Promise<unknown> = Promise.resolve();

/** Draws a diagram and returns it as an SVG document (text), or throws. */
async function drawDiagram(code: string): Promise<string> {
  const mermaid = await loadMermaid();
  const run = queue.then(async () => {
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      suppressErrorRendering: true,
      htmlLabels: false,
      theme: prefersDark() ? 'dark' : 'neutral',
      fontFamily: 'sans-serif',
    });
    renderCount += 1;
    const { svg } = await mermaid.render(`glosa-mermaid-${String(renderCount)}`, code);
    return sizedSvg(svg);
  });
  queue = run.catch(() => undefined);
  return run;
}

/**
 * Mermaid sizes its SVG to its container (width 100%). An image has no container, so the
 * SVG gets its own size from the viewBox. Parsed as XML, never attached to the page.
 */
function sizedSvg(svg: string): string {
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
  const root = doc.documentElement;
  const box = root
    .getAttribute('viewBox')
    ?.trim()
    .split(/[\s,]+/)
    .map(Number);
  if (box?.length === 4 && box.every((n) => Number.isFinite(n))) {
    root.setAttribute('width', String(box[2]));
    root.setAttribute('height', String(box[3]));
    root.style.removeProperty('max-width');
  }
  return new XMLSerializer().serializeToString(doc);
}

const svgUrl = (svg: string): string =>
  `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

export const MermaidCodeBlock = CodeBlock.extend<MermaidCodeBlockOptions>({
  addOptions() {
    return {
      ...(this.parent?.() as CodeBlockOptions),
      labels: null,
    };
  },

  addNodeView() {
    const labels = this.options.labels ?? DEFAULT_LABELS;
    const languageClassPrefix = this.options.languageClassPrefix ?? 'language-';
    const editor = this.editor;

    return ({ node: initialNode, getPos }) => {
      let node = initialNode;
      const mermaid = isMermaid(node);

      const pre = document.createElement('pre');
      const code = document.createElement('code');
      pre.append(code);
      const setLanguageClass = (n: PMNode) => {
        const language: unknown = n.attrs.language;
        code.className =
          typeof language === 'string' && language ? languageClassPrefix + language : '';
      };
      setLanguageClass(node);

      if (!mermaid) {
        return {
          dom: pre,
          contentDOM: code,
          update: (updated) => {
            if (updated.type !== node.type || isMermaid(updated)) return false;
            node = updated;
            setLanguageClass(node);
            return true;
          },
        };
      }

      const dom = document.createElement('div');
      dom.className = 'glosa-mermaid';

      const bar = document.createElement('div');
      bar.className = 'glosa-mermaid-bar';
      bar.contentEditable = 'false';
      bar.setAttribute('role', 'group');
      bar.setAttribute('aria-label', labels.view);
      const button = (text: string) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = text;
        bar.append(b);
        return b;
      };
      const diagramButton = button(labels.diagram);
      const codeButton = button(labels.code);

      const figure = document.createElement('div');
      figure.className = 'glosa-mermaid-figure';
      figure.contentEditable = 'false';
      const img = document.createElement('img');
      img.alt = labels.alt;
      const message = document.createElement('p');
      message.className = 'glosa-mermaid-message';
      message.setAttribute('role', 'status');
      figure.append(img, message);

      dom.append(bar, figure, pre);

      // `chosen` is the view the person picked. While the cursor is inside a diagram's code,
      // the code shows so typing is never invisible; leaving it shows the diagram again.
      let chosen: 'diagram' | 'code' = 'diagram';
      let editing = false;
      let drawn: string | null = null;
      let failed = false;
      let timer: ReturnType<typeof setTimeout> | undefined;
      let destroyed = false;

      const showing = (): 'diagram' | 'code' => (editing ? 'code' : chosen);

      const paint = () => {
        const view = showing();
        dom.dataset.view = view;
        diagramButton.setAttribute('aria-pressed', String(view === 'diagram'));
        codeButton.setAttribute('aria-pressed', String(view === 'code'));
        figure.hidden = view !== 'diagram';
        // A diagram that can't be drawn shows its code under the message.
        pre.hidden = view === 'diagram' && !failed;
        img.hidden = failed || drawn === null;
        if (failed) message.textContent = labels.error;
        else if (drawn === null) message.textContent = labels.loading;
        else message.textContent = '';
        message.hidden = message.textContent === '';
      };

      const draw = () => {
        const source = node.textContent;
        void drawDiagram(source).then(
          (svg) => {
            if (destroyed || source !== node.textContent) return;
            drawn = source;
            failed = false;
            img.src = svgUrl(svg);
            paint();
          },
          () => {
            if (destroyed || source !== node.textContent) return;
            drawn = null;
            failed = true;
            img.removeAttribute('src');
            paint();
          },
        );
      };
      const scheduleDraw = () => {
        clearTimeout(timer);
        timer = setTimeout(draw, 300);
      };

      const selectionInside = (): boolean => {
        const pos = getPos();
        if (typeof pos !== 'number') return false;
        const { from, to } = editor.state.selection;
        return from > pos && to < pos + node.nodeSize;
      };
      const onSelection = () => {
        const inside = selectionInside();
        if (inside === editing) return;
        editing = inside;
        paint();
      };

      const choose = (view: 'diagram' | 'code') => {
        chosen = view;
        if (view === 'code') {
          const pos = getPos();
          if (typeof pos === 'number') {
            editor
              .chain()
              .focus()
              .setTextSelection(pos + node.nodeSize - 1)
              .run();
          }
        } else if (editing) {
          // Move the cursor out of the code so the diagram can show.
          const pos = getPos();
          editing = false;
          if (typeof pos === 'number') editor.commands.setNodeSelection(pos);
        }
        paint();
      };
      diagramButton.addEventListener('click', () => {
        choose('diagram');
      });
      codeButton.addEventListener('click', () => {
        choose('code');
      });
      // A double click on the diagram opens its code, like renaming in the file tree.
      figure.addEventListener('dblclick', () => {
        choose('code');
      });

      const media = window.matchMedia('(prefers-color-scheme: dark)');
      const themeObserver = new MutationObserver(scheduleDraw);
      themeObserver.observe(document.documentElement, { attributeFilter: ['data-theme'] });
      media.addEventListener('change', scheduleDraw);
      editor.on('selectionUpdate', onSelection);

      paint();
      draw();

      return {
        dom,
        contentDOM: code,
        update: (updated) => {
          if (updated.type !== node.type || !isMermaid(updated)) return false;
          const changed = updated.textContent !== node.textContent;
          node = updated;
          setLanguageClass(node);
          if (changed) scheduleDraw();
          return true;
        },
        stopEvent: (event) => event.target instanceof globalThis.Node && bar.contains(event.target),
        ignoreMutation: (mutation) =>
          mutation.type !== 'selection' && !code.contains(mutation.target),
        destroy: () => {
          destroyed = true;
          clearTimeout(timer);
          themeObserver.disconnect();
          media.removeEventListener('change', scheduleDraw);
          editor.off('selectionUpdate', onSelection);
        },
      };
    };
  },
});
