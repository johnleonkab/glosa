import { describe, expect, it } from 'vitest';
import worker from './worker.ts';

const env = {
  PUBLIC_URL: 'https://glosa.example.workers.dev',
  SESSION_SECRET: 'y'.repeat(40),
  GITHUB_APP_CLIENT_ID: 'Iv1.test',
  GITHUB_APP_CLIENT_SECRET: 'secret',
  GITHUB_APP_SLUG: 'glosa-test',
  ASSETS: {
    fetch: (request: Request) =>
      Promise.resolve(new Response(`asset:${new URL(request.url).pathname}`)),
  },
};

describe('Cloudflare Worker entry', () => {
  it('answers the API with configuration from env bindings', async () => {
    const res = await worker.fetch(
      new Request('https://glosa.example.workers.dev/api/config'),
      env,
    );
    expect(await res.json()).toMatchObject({ googleEnabled: false });
    expect(res.headers.get('content-security-policy')).toContain("default-src 'self'");
  });

  it('starts sign-in with a callback on the public URL', async () => {
    const res = await worker.fetch(
      new Request('https://glosa.example.workers.dev/auth/github/start'),
      env,
    );
    const location = new URL(res.headers.get('location') ?? '');
    expect(location.searchParams.get('redirect_uri')).toBe(
      'https://glosa.example.workers.dev/auth/github/callback',
    );
    expect(res.headers.get('set-cookie')).toContain('Secure');
  });

  it('hands anything else to the static web app', async () => {
    const res = await worker.fetch(new Request('https://glosa.example.workers.dev/some/page'), env);
    expect(await res.text()).toBe('asset:/some/page');
  });
});
