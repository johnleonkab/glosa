/** "Glosa" set in italic serif, with the first letter rubricated like a manuscript initial. */
export function Wordmark({ size = 'md' }: { size?: 'md' | 'lg' }) {
  const cls = size === 'lg' ? 'text-title' : 'text-lede';
  return (
    <span className={`font-serif italic font-medium tracking-tight ${cls}`}>
      <span className="text-rubric">G</span>losa
    </span>
  );
}
