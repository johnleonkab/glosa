import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vitest/config';
import { headersFile } from './server/security-headers.ts';

const serverPort = process.env.PORT ?? '8787';

/** Writes dist/_headers, so hosts that serve dist/ themselves send Glosa's security headers. */
function securityHeadersFile(): Plugin {
  return {
    name: 'glosa-security-headers',
    apply: 'build',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: '_headers', source: headersFile() });
    },
  };
}

const escape = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/**
 * Link previews (X, LinkedIn, Slack, WhatsApp…): their crawlers don't run JavaScript, so the
 * Open Graph and Twitter Card tags must be in the HTML itself. Previews need absolute URLs, so
 * the instance's address comes from VITE_PUBLIC_SITE_URL at build time (relative without it).
 */
function socialPreview(): Plugin {
  const site = (process.env.VITE_PUBLIC_SITE_URL ?? '').replace(/\/+$/, '');
  const title = 'Glosa';
  const description =
    'Pon a todo tu equipo a trabajar con Git, tan fácil como escribir un documento: borradores, ' +
    'comentarios en el margen y propuestas antes de publicar, sin aprender Git.';
  const image = `${site}/og.png`;
  const tags: [string, string, string][] = [
    ['property', 'og:type', 'website'],
    ['property', 'og:site_name', title],
    ['property', 'og:title', title],
    ['property', 'og:description', description],
    ['property', 'og:locale', 'es_ES'],
    ['property', 'og:image', image],
    ['property', 'og:image:width', '1200'],
    ['property', 'og:image:height', '630'],
    [
      'property',
      'og:image:alt',
      'Glosa: pon a todo tu equipo a trabajar con Git, tan fácil como escribir un documento.',
    ],
    ['name', 'twitter:card', 'summary_large_image'],
    ['name', 'twitter:title', title],
    ['name', 'twitter:description', description],
    ['name', 'twitter:image', image],
  ];
  if (site) tags.push(['property', 'og:url', `${site}/`]);
  return {
    name: 'glosa-social-preview',
    transformIndexHtml: () =>
      tags.map(([attr, key, content]) => ({
        tag: 'meta',
        attrs: { [attr]: key, content: escape(content) },
        injectTo: 'head' as const,
      })),
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), securityHeadersFile(), socialPreview()],
  server: {
    port: 5173,
    strictPort: true,
    // In development the auth server runs separately; Vite forwards to it.
    proxy: {
      '/auth': `http://localhost:${serverPort}`,
      '/api': `http://localhost:${serverPort}`,
    },
  },
  build: {
    sourcemap: true,
  },
  test: {
    include: ['src/**/*.test.ts', 'server/**/*.test.ts'],
  },
});
