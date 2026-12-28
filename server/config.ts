export const DEFAULT_SOURCE_URL = 'https://github.com/johnleonkab/glosa';

/** Used unless GEMINI_MODEL says otherwise. */
export const DEFAULT_GEMINI_MODEL = 'gemini-3.8-flash';

export interface GeminiConfig {
  apiKey: string;
  model: string;
}

export interface ServerConfig {
  port: number;
  publicUrl: URL;
  sessionSecret: string;
  staticDir: string;
  /** Where people can get this instance's source code (AGPL-3.0, section 13). */
  sourceUrl: string;
  github: { clientId: string; clientSecret: string; appSlug: string };
  google: { clientId: string; clientSecret: string } | null;
  /** Writes the "What changed" recaps. Null turns them off. */
  gemini: GeminiConfig | null;
}

function required(env: EnvVars, name: string): string {
  const value = str(env, name)?.trim();
  if (!value) throw new Error(`Missing required environment variable ${name}. See .env.example.`);
  return value;
}

/** Environment variables (Node's process.env, or a Worker's env bindings). */
export type EnvVars = Record<string, unknown>;

const str = (env: EnvVars, name: string): string | undefined => {
  const value = env[name];
  return typeof value === 'string' ? value : undefined;
};

export function loadConfig(env: EnvVars): ServerConfig {
  const sessionSecret = required(env, 'SESSION_SECRET');
  if (sessionSecret.length < 32) {
    throw new Error('SESSION_SECRET must be at least 32 characters long.');
  }

  const sourceUrl = str(env, 'SOURCE_URL')?.trim();
  const googleId = str(env, 'GOOGLE_CLIENT_ID')?.trim();
  const googleSecret = str(env, 'GOOGLE_CLIENT_SECRET')?.trim();
  const geminiKey = str(env, 'GEMINI_API_KEY')?.trim();
  const geminiModel = str(env, 'GEMINI_MODEL')?.trim() ?? '';

  return {
    port: Number(str(env, 'PORT') ?? 8787),
    publicUrl: new URL(required(env, 'PUBLIC_URL')),
    sessionSecret,
    staticDir: str(env, 'STATIC_DIR') ?? 'dist',
    sourceUrl: sourceUrl !== undefined && sourceUrl !== '' ? sourceUrl : DEFAULT_SOURCE_URL,
    github: {
      clientId: required(env, 'GITHUB_APP_CLIENT_ID'),
      clientSecret: required(env, 'GITHUB_APP_CLIENT_SECRET'),
      appSlug: required(env, 'GITHUB_APP_SLUG'),
    },
    google: googleId && googleSecret ? { clientId: googleId, clientSecret: googleSecret } : null,
    gemini: geminiKey
      ? { apiKey: geminiKey, model: geminiModel === '' ? DEFAULT_GEMINI_MODEL : geminiModel }
      : null,
  };
}
