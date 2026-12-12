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

export default defineConfig({
  plugins: [react(), tailwindcss(), securityHeadersFile()],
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
