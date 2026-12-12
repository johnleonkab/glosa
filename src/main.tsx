import { PostHogErrorBoundary, PostHogProvider } from '@posthog/react';
import posthog from 'posthog-js';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import './i18n';
import { createWebPlatform } from './platform/web';
import './styles/index.css';

// Read the project token without a fallback: when it is missing, PostHog stays uninitialized
// and the app runs without analytics.
const posthogToken = (
  import.meta.env.VITE_PUBLIC_POSTHOG_PROJECT_TOKEN as string | undefined
)?.trim();

if (posthogToken) {
  posthog.init(posthogToken, {
    api_host: import.meta.env.VITE_PUBLIC_POSTHOG_HOST as string,
    defaults: '2026-08-30',
    // Uncaught errors and unhandled rejections; console errors stay off.
    capture_exceptions: {
      capture_unhandled_errors: true,
      capture_unhandled_rejections: true,
      capture_console_errors: false,
    },
  });
} else if (import.meta.env.DEV) {
  console.error(
    'VITE_PUBLIC_POSTHOG_PROJECT_TOKEN variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once VITE_PUBLIC_POSTHOG_PROJECT_TOKEN is configured',
  );
}

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');

const app = <App platform={createWebPlatform()} />;

createRoot(root).render(
  <StrictMode>
    {posthogToken ? (
      <PostHogProvider client={posthog}>
        <PostHogErrorBoundary>{app}</PostHogErrorBoundary>
      </PostHogProvider>
    ) : (
      app
    )}
  </StrictMode>,
);
