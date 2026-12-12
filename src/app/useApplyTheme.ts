import { useEffect } from 'react';
import { useUiStore } from '../state/ui';

/** Keeps <html data-theme> in sync with the preference ("system" removes it). */
export function useApplyTheme(): void {
  const theme = useUiStore((s) => s.theme);
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'system') delete root.dataset.theme;
    else root.dataset.theme = theme;
  }, [theme]);
}
