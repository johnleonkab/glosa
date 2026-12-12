import { beforeEach, describe, expect, it } from 'vitest';
import { SIDE_MAX, useTabsStore } from './tabs';

const ws = 'o/r@main';
const panelOf = (path: string) => useTabsStore.getState().panels[ws]?.[path];

describe('tab panels', () => {
  beforeEach(() => {
    useTabsStore.setState({ tabs: {}, panels: {} });
  });

  it('keeps the history panel with its tab, and forgets it when the tab closes', () => {
    const s = useTabsStore.getState();
    s.open(ws, 'a.md');
    s.setPanel(ws, 'a.md', { side: 'history', sideWidth: 400 });
    expect(panelOf('a.md')).toEqual({ side: 'history', sideWidth: 400 });
    s.close(ws, 'a.md');
    expect(panelOf('a.md')).toBeUndefined();
  });

  it('moves panels with renamed files and folders', () => {
    const s = useTabsStore.getState();
    s.open(ws, 'docs/a.md');
    s.setPanel(ws, 'docs/a.md', { side: 'comments' });
    s.rename(ws, 'docs', 'notes');
    expect(useTabsStore.getState().tabs[ws]).toEqual(['notes/a.md']);
    expect(panelOf('notes/a.md')?.side).toBe('comments');
    expect(panelOf('docs/a.md')).toBeUndefined();
  });

  it('clamps the panel width', () => {
    const s = useTabsStore.getState();
    s.open(ws, 'a.md');
    s.setPanel(ws, 'a.md', { sideWidth: 5000 });
    expect(panelOf('a.md')?.sideWidth).toBe(SIDE_MAX);
  });
});
