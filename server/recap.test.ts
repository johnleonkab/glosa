import { afterEach, describe, expect, it, vi } from 'vitest';
import { MAX_MATERIAL_CHARS as CLIENT_MAX } from '../src/core/recap/types.ts';
import { createApp } from './app.ts';
import { DEFAULT_GEMINI_MODEL, loadConfig } from './config.ts';
import { createProviders } from './providers.ts';
import { MAX_MATERIAL_CHARS, parseGeminiAnswer } from './recap.ts';
import { createSealer, SESSION_COOKIE, type Session } from './session.ts';

const env = {
  PUBLIC_URL: 'http://localhost:5173',
  SESSION_SECRET: 'x'.repeat(32),
  GITHUB_APP_CLIENT_ID: 'Iv1.test',
  GITHUB_APP_CLIENT_SECRET: 'secret',
  GITHUB_APP_SLUG: 'glosa-test',
};
const appWith = (extra: object) => {
  const config = loadConfig({ ...env, ...extra });
  return createApp(config, createProviders(config));
};
const app = appWith({ GEMINI_API_KEY: 'gemini-key' });

const session: Session = {
  google: null,
  github: {
    id: 1,
    login: 'ana',
    name: null,
    avatarUrl: '',
    accessToken: 'ghu_x',
    accessTokenExpiresAt: null,
    refreshToken: null,
    refreshTokenExpiresAt: null,
  },
};
const signedIn = async () => ({
  Cookie: `${SESSION_COOKIE}=${await createSealer(env.SESSION_SECRET).seal(session, 60)}`,
  'X-Glosa-Request': '1',
});
const post = (headers: Record<string, string>, body: unknown, to = app) =>
  to.request('/api/recap', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });

const SUMMARY = { overview: 'Nuevos precios.', points: [{ title: 'A', detail: 'B', sources: [] }] };
const answer = (text: string, finishReason = 'STOP') => ({
  candidates: [{ finishReason, content: { parts: [{ text: 'hm', thought: true }, { text }] } }],
});
const request = { language: 'es', material: '[V1] Precios' };

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('recap configuration', () => {
  it('is off without a key', async () => {
    const off = appWith({ GEMINI_API_KEY: ' ' });
    expect(await (await off.request('/api/config')).json()).toMatchObject({ recapEnabled: false });
    expect((await post(await signedIn(), request, off)).status).toBe(404);
  });

  it('uses the default model unless another is set, and never shows the key', async () => {
    expect(loadConfig({ ...env, GEMINI_API_KEY: 'k', GEMINI_MODEL: '' }).gemini?.model).toBe(
      DEFAULT_GEMINI_MODEL,
    );
    const text = await (await app.request('/api/config')).text();
    expect(text).toContain('"recapEnabled":true');
    expect(text).not.toContain('gemini-key');
  });

  it('accepts exactly what the browser may send', () => {
    expect(MAX_MATERIAL_CHARS).toBe(CLIENT_MAX);
  });
});

describe('POST /api/recap', () => {
  it('needs the CSRF header, a GitHub session and a valid request', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const headers = await signedIn();
    expect((await post({ Cookie: headers.Cookie }, request)).status).toBe(403);
    expect((await post({ 'X-Glosa-Request': '1' }, request)).status).toBe(401);
    expect((await post(headers, { ...request, language: 'xx' })).status).toBe(400);
    expect((await post(headers, { ...request, material: '' })).status).toBe(400);
    const tooLong = { ...request, material: 'x'.repeat(MAX_MATERIAL_CHARS + 1) };
    expect((await post(headers, tooLong)).status).toBe(400);
    const huge = { ...request, material: 'x'.repeat(MAX_MATERIAL_CHARS * 7) };
    expect((await post(headers, huge)).status).toBe(413);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('asks Gemini with the key in a header and returns the recap', async () => {
    const fetchMock = vi.fn((_url: string, _init: RequestInit) =>
      Promise.resolve(Response.json(answer(JSON.stringify(SUMMARY)))),
    );
    vi.stubGlobal('fetch', fetchMock);
    const res = await post(await signedIn(), request);
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual(SUMMARY);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toContain(`/models/${DEFAULT_GEMINI_MODEL}:generateContent`);
    expect(url).not.toContain('gemini-key');
    expect(new Headers(init?.headers).get('x-goog-api-key')).toBe('gemini-key');
    expect(init?.body).toContain('[V1] Precios');
  });

  it('tells a spent quota from other failures', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const headers = await signedIn();
    const failWith = (response: () => Promise<Response>) => {
      vi.stubGlobal('fetch', vi.fn(response));
      return post(headers, request);
    };
    expect((await failWith(() => Promise.resolve(new Response('', { status: 429 })))).status).toBe(
      503,
    );
    expect((await failWith(() => Promise.resolve(new Response('', { status: 400 })))).status).toBe(
      502,
    );
    expect((await failWith(() => Promise.reject(new Error('offline')))).status).toBe(502);
  });
});

describe('parseGeminiAnswer', () => {
  it('ignores thoughts and drops malformed points', () => {
    const points = [{ title: 'A', detail: 'B', sources: ['V1', 3] }, { title: 'only' }, null];
    expect(parseGeminiAnswer(answer(JSON.stringify({ overview: 'Hi', points })))).toEqual({
      overview: 'Hi',
      points: [{ title: 'A', detail: 'B', sources: ['V1'] }],
    });
  });

  it('refuses blocked, cut off or broken answers', () => {
    const whole = JSON.stringify(SUMMARY);
    expect(parseGeminiAnswer({ promptFeedback: { blockReason: 'SAFETY' } })).toBeNull();
    expect(parseGeminiAnswer(answer(whole, 'MAX_TOKENS'))).toBeNull();
    expect(parseGeminiAnswer(answer(whole.slice(0, 20)))).toBeNull();
    expect(parseGeminiAnswer(answer('{"overview":""}'))).toBeNull();
  });
});
