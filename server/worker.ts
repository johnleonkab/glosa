import type { Hono } from 'hono';
import { createApp } from './app.ts';
import { loadConfig, type EnvVars } from './config.ts';
import { createProviders } from './providers.ts';

/**
 * Cloudflare Workers entry point. Cloudflare serves the built web app (dist/) itself; only
 * /auth/* and /api/* reach this code (wrangler.jsonc: assets.run_worker_first).
 * Configuration comes from the Worker's vars and secrets instead of process.env.
 */
interface AssetsBinding {
  fetch: (request: Request) => Promise<Response>;
}

type WorkerEnv = EnvVars & { ASSETS?: AssetsBinding };

let app: Hono | null = null;

function appFor(env: WorkerEnv): Hono {
  if (!app) {
    const config = loadConfig(env);
    const instance = createApp(config, createProviders(config));
    // Anything else is the web app (normally Cloudflare answers these before the Worker runs).
    instance.all('*', (c) => (env.ASSETS ? env.ASSETS.fetch(c.req.raw) : c.notFound()));
    app = instance;
  }
  return app;
}

export default {
  fetch(request: Request, env: WorkerEnv): Response | Promise<Response> {
    return appFor(env).fetch(request, env);
  },
};
