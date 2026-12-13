import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Route, Routes, useNavigate } from 'react-router';
import { GitHubAuthError } from '../core/auth/types.ts';
import { AuthGate } from '../features/auth/AuthGate';
import { RepoPicker } from '../features/repos/RepoPicker';
import type { Platform } from '../platform/types.ts';
import { ShortcutsDialog } from '../features/help/ShortcutsDialog';
import { CommandPalette } from '../features/palette/CommandPalette';
import { useAppPaletteItems } from '../features/palette/useAppPaletteItems';
import { useHelpStore } from '../state/help';
import { usePaletteStore } from '../state/palette';
import { Loading } from '../ui/Loading';
import { matchesShortcut, SHORTCUTS } from '../ui/shortcuts';
import { PlatformProvider } from './platform';
import { useApplyTheme } from './useApplyTheme';

// The editor (CodeMirror, Markdown rendering) loads only when a repository is opened.
const SelfHostingGuide = lazy(() =>
  import('../features/guide/SelfHostingGuide').then((m) => ({ default: m.SelfHostingGuide })),
);
const DesktopSignedIn = lazy(() =>
  import('../features/auth/DesktopSignedIn').then((m) => ({ default: m.DesktopSignedIn })),
);
const SettingsPage = lazy(() =>
  import('../features/settings/SettingsPage').then((m) => ({ default: m.SettingsPage })),
);
const Workspace = lazy(() =>
  import('../features/workspace/Workspace').then((m) => ({ default: m.Workspace })),
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      retry: (count, error) => !(error instanceof GitHubAuthError) && count < 2,
    },
  },
});

/**
 * Shortcuts that work on every signed-in screen: ⌘, (Ctrl+,) opens settings, as in most desktop
 * editors, and ⌘/ lists every shortcut.
 */
function GlobalShortcuts() {
  const navigate = useNavigate();
  const setShortcutsOpen = useHelpStore((s) => s.setShortcutsOpen);
  const showPalette = usePaletteStore((s) => s.show);
  useAppPaletteItems();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (matchesShortcut(e, SHORTCUTS.quickOpen)) {
        e.preventDefault();
        showPalette();
      } else if (matchesShortcut(e, SHORTCUTS.commands)) {
        e.preventDefault();
        showPalette('>');
      } else if (matchesShortcut(e, SHORTCUTS.settings)) {
        e.preventDefault();
        void navigate('/settings');
      } else if (matchesShortcut(e, SHORTCUTS.shortcuts)) {
        e.preventDefault();
        setShortcutsOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [navigate, setShortcutsOpen, showPalette]);
  return (
    <>
      <ShortcutsDialog />
      <CommandPalette />
    </>
  );
}

export function App({ platform }: { platform: Platform }) {
  useApplyTheme();
  return (
    <PlatformProvider platform={platform}>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <Suspense
            fallback={
              <div className="p-12">
                <Loading />
              </div>
            }
          >
            <Routes>
              {/* Public pages, readable without signing in. */}
              <Route path="/self-hosting" element={<SelfHostingGuide />} />
              {/* The browser's last stop when signing in for the desktop app. */}
              <Route path="/desktop/signed-in" element={<DesktopSignedIn />} />
              {/* Everything else needs a session (signed out, "/" shows the landing). */}
              <Route
                path="*"
                element={
                  <AuthGate>
                    <GlobalShortcuts />
                    <Routes>
                      <Route index element={<RepoPicker />} />
                      <Route path="settings/:section?" element={<SettingsPage />} />
                      <Route path=":owner/:repo/*" element={<Workspace />} />
                    </Routes>
                  </AuthGate>
                }
              />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </QueryClientProvider>
    </PlatformProvider>
  );
}
