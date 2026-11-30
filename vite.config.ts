import { readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { contentPlugin } from './scripts/content/plugin.ts';
import { headersFor, parseHeaders } from './scripts/headers.mjs';

/** `vite preview` (and so the E2E run) serves the same headers as production. */
const productionHeaders = (): Plugin => ({
  name: 'production-headers',
  configurePreviewServer(server) {
    const rules = parseHeaders(readFileSync('public/_headers', 'utf8'));
    server.middlewares.use((req, res, next) => {
      const path = (req.url ?? '/').split('?')[0] ?? '/';
      for (const [name, value] of Object.entries(headersFor(rules, path))) res.setHeader(name, value);
      next();
    });
  },
});

export default defineConfig({
  plugins: [react(), productionHeaders(), contentPlugin()],
  build: { target: ['chrome111', 'edge111', 'firefox114', 'safari16.4'] },
});
