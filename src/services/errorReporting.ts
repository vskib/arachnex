import { captureException, init, type ErrorEvent } from '@sentry/browser'

/**
 * Crash reports to Sentry. Off unless VITE_SENTRY_DSN is set.
 *
 * This app holds people's locations, so a report is rebuilt from an allow-list:
 * what went wrong, where in the code, and on what kind of device. When you add a
 * field, check /privacy still describes what leaves the device.
 */

/** Takes anything that could identify someone out of free text. */
export function redact(text: string): string {
  return (
    text
      // Invite tokens are in the fragment; Supabase filters are in the query.
      .replace(/\b(https?:\/\/[^\s?#"')]+)[?#][^\s"')]*/g, '$1')
      // Postgres quotes the offending row back.
      .replace(/=\([^)]*\)/g, '=([redacted])')
      .replace(/(row contains )\([^)]*\)/g, '$1([redacted])')
      .replace(/[^\s@"'()<>]+@[^\s@"'()<>]+\.[a-z]{2,}/gi, '[email]')
      .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '[id]')
      .replace(/\b[\w-]{10,}\.[\w-]{10,}\.[\w-]{5,}|\b[\w-]{32,}\b/g, '[token]')
      // Coordinates. Three decimals is already about 100 m.
      .replace(/-?\d+\.\d{3,}/g, '[number]')
  )
}

const bare = (url: string) => url.split(/[?#]/)[0]

export function scrubEvent(event: ErrorEvent): ErrorEvent {
  const userAgent = event.request?.headers?.['User-Agent']
  return {
    type: undefined,
    event_id: event.event_id,
    timestamp: event.timestamp,
    level: event.level,
    platform: event.platform,
    release: event.release,
    environment: event.environment,
    sdk: event.sdk,
    debug_meta: event.debug_meta,
    request: event.request?.url
      ? { url: bare(event.request.url), ...(userAgent && { headers: { 'User-Agent': userAgent } }) }
      : undefined,
    message: event.message === undefined ? undefined : redact(event.message),
    exception: event.exception && {
      values: event.exception.values?.map(({ type, value, mechanism, stacktrace }) => ({
        type,
        value: value === undefined ? undefined : redact(value),
        mechanism: mechanism && { type: mechanism.type, handled: mechanism.handled },
        stacktrace: stacktrace && {
          frames: stacktrace.frames?.map(({ vars: _vars, filename, abs_path, ...frame }) => ({
            ...frame,
            ...(filename && { filename: bare(filename) }),
            ...(abs_path && { abs_path: bare(abs_path) }),
          })),
        },
      })),
    },
  }
}

export function startErrorReporting(): void {
  const dsn = import.meta.env.VITE_SENTRY_DSN
  if (!dsn) return
  init({
    dsn,
    release: `arachnex@${import.meta.env.VITE_APP_VERSION}`,
    dataCollection: { userInfo: false, cookies: false, httpHeaders: { request: { allow: ['User-Agent'] }, response: false }, httpBodies: [], urlQueryParams: false },
    // No session pings: nothing is sent unless something broke.
    integrations: (defaults) => defaults.filter((i) => i.name !== 'BrowserSession'),
    // Clicks, requests and console lines carry names and places.
    beforeBreadcrumb: () => null,
    beforeSend: scrubEvent,
  })
}

/** For errors that were caught, which Sentry can't see by itself. */
export function reportError(error: unknown): void {
  captureException(error)
}
