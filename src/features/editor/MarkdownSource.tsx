import { EditorView } from '@codemirror/view';
import { useEffect, useRef } from 'react';
import { createEditorState } from './codemirror';

interface MarkdownSourceProps {
  /** Initial text. The editor owns the text after mount; remount (key) to load another file. */
  initialText: string;
  label: string;
  onChange: (text: string) => void;
}

export function MarkdownSource({ initialText, label, onChange }: MarkdownSourceProps) {
  const host = useRef<HTMLDivElement>(null);
  const onChangeRef = useRef(onChange);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    if (!host.current) return;
    const view = new EditorView({
      state: createEditorState({
        doc: initialText,
        label,
        onChange: (text) => {
          onChangeRef.current(text);
        },
      }),
      parent: host.current,
    });
    return () => {
      view.destroy();
    };
    // initialText is deliberately read once; the parent remounts with a key per file.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [label]);

  return <div ref={host} className="h-full" />;
}
