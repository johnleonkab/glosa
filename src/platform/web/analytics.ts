import type { PostHog } from 'posthog-js';
import { redactEvent } from './analytics-privacy.ts';

/**
 * Optional product analytics (PostHog), off unless VITE_PUBLIC_POSTHOG_PROJECT_TOKEN is set at
 * build time. posthog-js is loaded on demand, so instances without analytics never download it.
 *
 * Privacy, by design:
 * - Only the named events below are sent: no automatic click capture, heatmaps or session
 *   recording, which would pick up file names and document text.
 * - Addresses are reduced to their shape (`/[space]/[document]`) before anything is sent.
 * - Nothing is stored on the device (memory persistence), so no cookie banner is needed.
 * - Global Privacy Control turns analytics off entirely. The older Do Not Track signal is not
 *   used: browsers no longer support it as a standard and nothing identifying is collected.
 * Event properties must never carry document content, names of spaces or files, or emails.
 */

type Properties = Record<string, string | number | boolean>;

let client: Promise<PostHog | null> = Promise.resolve(null);

/** The person's browser asks sites not to share or sell their data (not yet in TypeScript's DOM types). */
function globalPrivacyControl(): boolean {
  return (
    (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true
  );
}

export function initAnalytics() {
  const token = (import.meta.env.VITE_PUBLIC_POSTHOG_PROJECT_TOKEN as string | undefined)?.trim();
  if (!token || globalPrivacyControl()) return;
  const host = (import.meta.env.VITE_PUBLIC_POSTHOG_HOST as string | undefined)?.trim();

  client = import('posthog-js')
    .then(({ default: posthog }) => {
      posthog.init(token, {
        ...(host ? { api_host: host } : {}),
        defaults: '2026-08-30',
        persistence: 'memory',
        autocapture: false,
        capture_heatmaps: false,
        capture_dead_clicks: false,
        rageclick: false,
        disable_session_recording: true,
        disable_surveys: true,
        // Uncaught errors and unhandled rejections; console errors stay off.
        capture_exceptions: {
          capture_unhandled_errors: true,
          capture_unhandled_rejections: true,
          capture_console_errors: false,
        },
        before_send: (event) => redactEvent(event, window.location.origin),
      });
      return posthog;
    })
    .catch(() => null);
}

/** Records a product event. Never throws and never waits. */
export function track(event: string, properties?: Properties) {
  void client.then((posthog) => posthog?.capture(event, properties));
}

/** Ties later events to a person: the GitHub account id, plus their login. */
export function identify(id: string, properties: Properties) {
  void client.then((posthog) => posthog?.identify(id, properties));
}

/** Starts the next person on a fresh anonymous id (on sign-out). */
export function resetIdentity() {
  void client.then((posthog) => posthog?.reset());
}
