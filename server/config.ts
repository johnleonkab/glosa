export interface ServerConfig {
  port: number;
  publicUrl: URL;
  sessionSecret: string;
  staticDir: string;
  github: { clientId: string; clientSecret: string; appSlug: string };
  google: { clientId: string; clientSecret: string } | null;
}

function required(env: NodeJS.ProcessEnv, name: string): string {
  const value = env[name]?.trim();
  if (!value) throw new Error(`Missing required environment variable ${name}. See .env.example.`);
  return value;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  const sessionSecret = required(env, 'SESSION_SECRET');
  if (sessionSecret.length < 32) {
    throw new Error('SESSION_SECRET must be at least 32 characters long.');
  }

  const googleId = env.GOOGLE_CLIENT_ID?.trim();
  const googleSecret = env.GOOGLE_CLIENT_SECRET?.trim();

  return {
    port: Number(env.PORT ?? 8787),
    publicUrl: new URL(required(env, 'PUBLIC_URL')),
    sessionSecret,
    staticDir: env.STATIC_DIR ?? 'dist',
    github: {
      clientId: required(env, 'GITHUB_APP_CLIENT_ID'),
      clientSecret: required(env, 'GITHUB_APP_CLIENT_SECRET'),
      appSlug: required(env, 'GITHUB_APP_SLUG'),
    },
    google: googleId && googleSecret ? { clientId: googleId, clientSecret: googleSecret } : null,
  };
}
