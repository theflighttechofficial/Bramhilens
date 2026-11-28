import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// Website (index.html) + installable offline app (app.html) from one build.
export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false,
      includeAssets: ['icons/*.png', 'samples/*.jpg', 'model/*', 'og-image.jpg', 'screens/*.jpg'],
      manifest: {
        id: './app.html',
        name: 'BrahmiLens — read & write Tamil-Brahmi',
        short_name: 'BrahmiLens',
        description: 'Read Tamil-Brahmi stone inscriptions from photos, write English or Tamil in Tamil-Brahmi, and explore famous finds. Works offline.',
        start_url: './app.html',
        scope: './',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#ece4d6',
        theme_color: '#ece4d6',
        lang: 'en',
        categories: ['education', 'utilities', 'books'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,jpg,svg,woff2,json,bin,webmanifest}'],
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        navigateFallback: null,
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/[abc]\.tile\.openstreetmap\.org\//,
            handler: 'CacheFirst',
            options: { cacheName: 'osm-tiles', expiration: { maxEntries: 400, maxAgeSeconds: 60 * 60 * 24 * 30 } },
          },
        ],
      },
    }),
  ],
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 900,
    rollupOptions: { input: { index: 'index.html', app: 'app.html' } },
  },
  worker: { format: 'es' },
  server: { host: true },
})
