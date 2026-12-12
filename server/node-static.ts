import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { serveStatic } from '@hono/node-server/serve-static';
import type { Hono } from 'hono';

/** Serves the built web app (dist/) from the Node server, with the SPA fallback. */
export function serveWebApp(app: Hono, staticDir: string): void {
  if (!existsSync(join(staticDir, 'index.html'))) return;
  // _headers is for hosts that serve dist/ themselves; the Node server sends the headers itself.
  app.get('/_headers', (c) => c.notFound());
  app.use('/assets/*', async (c, next) => {
    await next();
    c.header('Cache-Control', 'public, max-age=31536000, immutable');
  });
  app.use('*', serveStatic({ root: staticDir }));
  // Client-side routes fall back to the SPA shell.
  app.get('*', serveStatic({ path: join(staticDir, 'index.html') }));
}
