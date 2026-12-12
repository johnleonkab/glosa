import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Route, Routes, useNavigate } from 'react-router';
import { GitHubAuthError } from '../core/auth/types.ts';
import { AuthGate } from '../features/auth/AuthGate';
import { RepoPicker } from '../features/repos/RepoPicker';
import type { Platform } from '../platform/web';
import { Loading } from '../ui/Loading';
import { PlatformProvider } from './platform';
import { useApplyTheme } from './useApplyTheme';

// The editor (CodeMirror, Markdown rendering) loads only when a repository is opened.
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

/** ⌘, (Ctrl+, on Windows and Linux) opens settings, as in most desktop editors. */
function GlobalShortcuts() {
  const navigate = useNavigate();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === ',') {
        e.preventDefault();
        void navigate('/settings');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [navigate]);
  return null;
}

export function App({ platform }: { platform: Platform }) {
  useApplyTheme();
  return (
    <PlatformProvider platform={platform}>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <AuthGate>
            <GlobalShortcuts />
            <Suspense
              fallback={
                <div className="p-12">
                  <Loading />
                </div>
              }
            >
              <Routes>
                <Route path="/" element={<RepoPicker />} />
                <Route path="/settings/:section?" element={<SettingsPage />} />
                <Route path="/:owner/:repo/*" element={<Workspace />} />
              </Routes>
            </Suspense>
          </AuthGate>
        </BrowserRouter>
      </QueryClientProvider>
    </PlatformProvider>
  );
}
