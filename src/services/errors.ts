/**
 * Maps database error codes (raised by the ARACHNEX SQL functions) and
 * common transport errors to messages that say what happened and what to
 * do. The server's own message is used as a fallback detail.
 */
export interface DbError {
  code?: string
  message: string
}

const MESSAGES: Record<string, string> = {
  AX401: 'Your session has ended. Sign in again.',
  AX403: 'You don’t have permission to do that in this circle.',
  AX404: 'That wasn’t found. It may have been removed, or you may no longer have access.',
  AX409: '', // context-specific; use the server message
  AX410: 'This invitation has expired. Ask for a new one.',
  AX411: 'This invitation was cancelled by the circle owner. Ask for a new one.',
  AX412: 'This invitation has already been used. Ask for a new one.',
  AX422: '', // validation; server message names the field
  AX429: '', // limits; server message names the limit
  '23505': 'That username is taken. Try another.', // the only unique value people type
  '42501': 'You don’t have permission to do that.',
  PGRST202: 'The database is missing its latest update, so this doesn’t work yet.',
  PGRST204: 'The database is missing its latest update, so this can’t be saved yet.',
  PGRST205: 'The database is missing its latest update, so this doesn’t work yet.',
  PGRST301: 'Your session has ended. Sign in again.',
}

export function isDbError(value: unknown): value is DbError {
  return typeof value === 'object' && value !== null && 'message' in value
}

export function describeError(error: unknown): string {
  if (!isDbError(error)) return 'Something went wrong. Try again.'
  const mapped = error.code ? MESSAGES[error.code] : undefined
  if (mapped) return mapped
  const msg = error.message
  if (/failed to fetch|network|load failed/i.test(msg)) {
    return 'Can’t reach the server. Check your connection and try again.'
  }
  // AX409/AX422/AX429 messages are written for people in the SQL functions.
  return msg.endsWith('.') ? msg : `${msg}.`
}

/** The server refused, as opposed to being unreachable, busy or rate limited. */
export function isRejected(error: unknown): boolean {
  const status = (error as { status?: unknown } | null)?.status
  return typeof status === 'number' && status >= 400 && status < 500 && status !== 429
}

export function errorCode(error: unknown): string | undefined {
  return isDbError(error) ? error.code : undefined
}
