/// <reference types="vitest/config" />
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { isSecretKey } from './src/utils/secretKey.ts'

/** Every VITE_* value ends up in the public bundle, so stop before a secret does. */
const refuseSecrets: Plugin = {
  name: 'arx-refuse-secrets',
  configResolved({ env }) {
    for (const [name, value] of Object.entries(env)) {
      if (typeof value === 'string' && isSecretKey(value)) {
        throw new Error(`${name} holds a secret key, which would be published to everyone. Use the anon / publishable key.`)
      }
    }
    // The private key is shorter, so this also catches the two being swapped.
    const pushKey: unknown = env.VITE_VAPID_PUBLIC_KEY
    if (pushKey && !/^B[\w-]{86}$/.test(String(pushKey))) {
      throw new Error('VITE_VAPID_PUBLIC_KEY is not a public key. Copy it again from "npm run push:keys".')
    }
  },
}

// Asking for push without Firebase's settings crashes the Android app, so a
// build without them leaves it off.
const androidPush = existsSync(new URL('./android/app/google-services.json', import.meta.url))

// Tells crash reports apart by release.
const appVersion =
  /versionName "([^"]+)"/.exec(readFileSync(new URL('./android/app/build.gradle', import.meta.url), 'utf8'))?.[1] ?? 'unknown'

export default defineConfig({
  define: process.env.VITEST
    ? {}
    : {
        'import.meta.env.VITE_ANDROID_PUSH': JSON.stringify(androidPush ? 'on' : 'off'),
        'import.meta.env.VITE_APP_VERSION': JSON.stringify(appVersion),
      },
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  plugins: [
    refuseSecrets,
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
        description: 'Private location sharing for your circle of friends and family. One thread between you and home.',
        theme_color: '#0A0A0D',
        background_color: '#0A0A0D',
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
        // No runtimeCaching entries: private API responses are never cached
        // here. What's kept for offline use is per account and wiped on
        // sign-out: see src/services/offlineCache.ts.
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
