import { serve } from '@hono/node-server';
import { createApp } from './app.ts';
import { loadConfig } from './config.ts';
import { createProviders } from './providers.ts';

const config = loadConfig();
const app = createApp(config, createProviders(config));

serve({ fetch: app.fetch, port: config.port }, (info) => {
  console.log(`Glosa server listening on http://localhost:${info.port}`);
  console.log(`Public URL: ${config.publicUrl.href}`);
});
