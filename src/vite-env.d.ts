/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string
  readonly VITE_SUPABASE_ANON_KEY?: string
  readonly VITE_MAP_STYLE_URL?: string
  readonly VITE_VAPID_PUBLIC_KEY?: string
  readonly VITE_SENTRY_DSN?: string
  /** versionName from android/app/build.gradle, set by vite.config.ts. */
  readonly VITE_APP_VERSION?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
