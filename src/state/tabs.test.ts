import { beforeEach, describe, expect, it } from 'vitest';
import { HISTORY_MAX, useTabsStore } from './tabs';

const ws = 'o/r@main';
const panelOf = (path: string) => useTabsStore.getState().panels[ws]?.[path];

describe('tab panels', () => {
  beforeEach(() => {
    useTabsStore.setState({ tabs: {}, panels: {} });
  });

  it('keeps the history panel with its tab, and forgets it when the tab closes', () => {
    const s = useTabsStore.getState();
    s.open(ws, 'a.md');
    s.setPanel(ws, 'a.md', { historyOpen: true, historyWidth: 400 });
    expect(panelOf('a.md')).toEqual({ historyOpen: true, historyWidth: 400 });
    s.close(ws, 'a.md');
    expect(panelOf('a.md')).toBeUndefined();
  });

  it('moves panels with renamed files and folders', () => {
    const s = useTabsStore.getState();
    s.open(ws, 'docs/a.md');
    s.setPanel(ws, 'docs/a.md', { historyOpen: true });
    s.rename(ws, 'docs', 'notes');
    expect(useTabsStore.getState().tabs[ws]).toEqual(['notes/a.md']);
    expect(panelOf('notes/a.md')?.historyOpen).toBe(true);
    expect(panelOf('docs/a.md')).toBeUndefined();
  });

  it('clamps the panel width', () => {
    const s = useTabsStore.getState();
    s.open(ws, 'a.md');
    s.setPanel(ws, 'a.md', { historyWidth: 5000 });
    expect(panelOf('a.md')?.historyWidth).toBe(HISTORY_MAX);
  });
});
