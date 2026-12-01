import { readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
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

const pwa = VitePWA({
  registerType: 'prompt', // the app asks; nothing reloads on its own
  injectRegister: false, // src/app/updates.ts does it
  includeAssets: [], // the globs below are the whole list
  manifest: {
    id: '/',
    name: 'Sailing School',
    short_name: 'Sailing School',
    lang: 'el',
    start_url: '/',
    display: 'standalone',
    background_color: '#e9f5f4',
    theme_color: '#e9f5f4',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  },
  workbox: {
    // The shell. Content is kept when an island is opened, so the first visit stays small.
    globPatterns: ['index.html', 'assets/*.{js,css}', 'icon.svg'],
    cleanupOutdatedCaches: true,
    clientsClaim: true, // the first visit already keeps what it opens
    inlineWorkboxRuntime: true,
    sourcemap: false,
    runtimeCaching: [
      {
        urlPattern: ({ url, sameOrigin }) => sameOrigin && /^\/content\/[\w-]+-[0-9a-f]{12}\.json$/.test(url.pathname),
        handler: 'CacheFirst', // the name has a hash: a file never changes
        options: { cacheName: 'content', cacheableResponse: { statuses: [200] }, expiration: { maxEntries: 60 } },
      },
    ],
  },
});

export default defineConfig({
  plugins: [react(), productionHeaders(), contentPlugin(), pwa],
  build: { target: ['chrome111', 'edge111', 'firefox114', 'safari16.4'] },
});
