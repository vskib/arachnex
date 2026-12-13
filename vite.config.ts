/// <reference types="vitest/config" />
import { fileURLToPath, URL } from 'node:url'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // 'prompt' lets the user choose when to reload into a new version
      // instead of the page silently swapping under them mid-session.
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icons/favicon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'ARACHNEX',
        short_name: 'ARACHNEX',
        description: 'Private location-sharing network for friends and family. Stay connected. Stay close.',
        theme_color: '#07111F',
        background_color: '#07111F',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        scope: '/',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Precache only the static app shell (JS/CSS/HTML/icons/fonts).
        // Fonts: only the Latin subsets; other scripts still load on demand.
        globPatterns: ['**/*.{js,css,html,svg,png}', '**/*-latin-{400,500,600,wdth}-normal-*.woff2'],
        navigateFallback: '/index.html',
        // Never treat Supabase API/auth/realtime/storage as navigations.
        navigateFallbackDenylist: [/^\/auth\//, /^\/rest\//, /^\/realtime\//, /^\/storage\//],
        // No runtimeCaching entries: private API responses (locations,
        // circles, alerts) are deliberately never written to any cache.
        runtimeCaching: [],
        importScripts: ['/notification-click.js'],
        globIgnores: ['notification-click.js'],
        cleanupOutdatedCaches: true,
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
      },
      devOptions: { enabled: false },
    }),
  ],
  // Module workers (MapLibre's worker uses ES imports).
  worker: { format: 'es' },
  build: {
    // The Tracker chunk carries MapLibre GL (~1.1 MB, ~300 kB gzipped). It is
    // lazy-loaded, so sign-in and other pages never download it.
    chunkSizeWarningLimit: 1200,
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
})
