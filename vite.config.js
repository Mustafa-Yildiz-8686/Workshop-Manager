import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

const PROD_CSP = [
  "default-src 'self'",
  "script-src 'self' https://*.firebasedatabase.app https://*.firebaseio.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob:",
  "connect-src 'self' https://*.googleapis.com https://*.firebasedatabase.app wss://*.firebasedatabase.app https://*.firebaseio.com wss://*.firebaseio.com https://fonts.googleapis.com https://fonts.gstatic.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

const injectProdCsp = () => ({
  name: 'inject-prod-csp',
  apply: 'build',
  transformIndexHtml(html) {
    return html.replace(
      '<meta name="referrer"',
      `<meta http-equiv="Content-Security-Policy" content="${PROD_CSP}" />\n    <meta name="referrer"`
    );
  },
});

export default defineConfig({
  base: '/Workshop-Manager/',
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/@firebase') || id.includes('node_modules/faye-websocket')) {
            return 'firebase';
          }
          if (id.includes('node_modules/react') || id.includes('node_modules/scheduler')) {
            return 'react-vendor';
          }
          if (id.includes('node_modules/lucide-react')) {
            return 'icons';
          }
        },
      },
    },
  },
  plugins: [
    react(),
    injectProdCsp(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.ico', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'Workshop Manager',
        short_name: 'Workshop',
        description: 'Atölye ekipmanlarını ve ekip zimmetlerini gerçek zamanlı yönetin',
        theme_color: '#0b1120',
        background_color: '#060a14',
        display: 'standalone',
        scope: '/Workshop-Manager/',
        start_url: '/Workshop-Manager/',
        icons: [
          {
            src: 'icons/icon-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'icons/icon-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'icons/icon-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
        shortcuts: [
          {
            name: 'Ekipmanlar / Assets',
            short_name: 'Ekipmanlar',
            url: '/Workshop-Manager/?tab=assets',
            icons: [{ src: 'icons/icon-192x192.png', sizes: '192x192', type: 'image/png' }],
          },
          {
            name: 'Yeni Zimmet / Checkout',
            short_name: 'Zimmet',
            url: '/Workshop-Manager/?tab=checkout',
            icons: [{ src: 'icons/icon-192x192.png', sizes: '192x192', type: 'image/png' }],
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,webp,woff2}'],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-cache',
              expiration: { maxEntries: 10, maxAgeSeconds: 365 * 24 * 60 * 60 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'gstatic-fonts-cache',
              expiration: { maxEntries: 10, maxAgeSeconds: 365 * 24 * 60 * 60 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
});
