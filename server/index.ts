import { serve } from '@hono/node-server';
import { createApp } from './app.ts';
import { loadConfig } from './config.ts';
import { serveWebApp } from './node-static.ts';
import { createProviders } from './providers.ts';

/** Node entry point: local development, Docker and VPS deployments. */
const config = loadConfig(process.env);
const app = createApp(config, createProviders(config));
serveWebApp(app, config.staticDir);

serve({ fetch: app.fetch, port: config.port }, (info) => {
  console.log(`Glosa server listening on http://localhost:${info.port}`);
  console.log(`Public URL: ${config.publicUrl.href}`);
});
