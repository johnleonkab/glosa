/**
 * Splits Markdown into the parts people think in when comparing versions: a paragraph (even if
 * it is wrapped over several lines), a heading, one list item, one table row, a code block, a
 * blank line. Joining the parts with "\n" gives back the exact text.
 */

const FENCE = /^\s{0,3}(`{3,}|~{3,})/;
/** Lines that always start their own part. */
const STANDALONE = /^\s{0,3}(#{1,6}(\s|$)|\||<|(-\s*){3,}$|(\*\s*){3,}$|(_\s*){3,}$)/;
/** Lines that start a part that later plain lines can continue (a list item, a quote). */
const STARTER = /^\s*([-*+]|\d{1,9}[.)])(\s|$)|^\s{0,3}>/;

export function splitUnits(text: string): string[] {
  const units: string[] = [];
  let fence: string | null = null;
  let joinable = false;

  const append = (line: string) => {
    units[units.length - 1] = `${units[units.length - 1] ?? ''}\n${line}`;
  };

  const lines = text.split('\n');
  // Frontmatter: each property line is its own part, so changes to different properties combine.
  let start = 0;
  if (/^---[ \t]*$/.test(lines[0] ?? '')) {
    const close = lines.findIndex((l, i) => i > 0 && /^---[ \t]*$/.test(l));
    if (close > 0) {
      units.push(...lines.slice(0, close + 1));
      start = close + 1;
    }
  }

  for (const line of lines.slice(start)) {
    if (fence !== null) {
      append(line);
      const trimmed = line.trim();
      if (trimmed.startsWith(fence) && /^[`~]*$/.test(trimmed)) fence = null;
      continue;
    }
    const open = FENCE.exec(line);
    if (open) {
      units.push(line);
      fence = open[1] ?? '```';
      joinable = false;
    } else if (line.trim() === '' || STANDALONE.test(line)) {
      units.push(line);
      joinable = false;
    } else if (STARTER.test(line)) {
      units.push(line);
      joinable = true;
    } else if (joinable) {
      append(line);
    } else {
      units.push(line);
      joinable = true;
    }
  }
  return units;
}

/** True for parts that sit next to each other without a blank line (list items, table rows). */
export function isTightUnit(unit: string): boolean {
  return /^\s*([-*+]|\d{1,9}[.)])(\s|$)/.test(unit) || /^\s{0,3}\|/.test(unit);
}
