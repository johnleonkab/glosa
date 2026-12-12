import { serve } from '@hono/node-server';
import { createApp } from './app.ts';
import { loadConfig } from './config.ts';
import { serveWebApp } from './node-static.ts';
import { createProviders } from './providers.ts';
import { createPostHogLogs } from './posthog-logs.ts';

/** Node entry point: local development, Docker and VPS deployments. */
const config = loadConfig(process.env);
const posthogLogs = createPostHogLogs(process.env);
const app = createApp(config, createProviders(config), posthogLogs.log);
serveWebApp(app, config.staticDir);

serve({ fetch: app.fetch, port: config.port }, (info) => {
  console.log(`Glosa server listening on http://localhost:${info.port}`);
  console.log(`Public URL: ${config.publicUrl.href}`);
  posthogLogs.log('info', 'server_started', {
    port: info.port,
    google_sign_in_enabled: config.google !== null,
  });
});

// Flush buffered PostHog logs on shutdown only; never while starting up or serving.
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    void posthogLogs.shutdown().finally(() => process.exit(0));
  });
}
