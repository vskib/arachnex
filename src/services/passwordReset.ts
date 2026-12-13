import { getSupabase } from './supabase'

/**
 * What a password reset email's link carries in its #fragment:
 *   token    our own email template: a one-time token, not yet used
 *   session  Supabase's default template, which uses the token up itself and
 *            then redirects here with a session
 *   expired  the same, when the link was too old or already used
 */
export type RecoveryLink =
  | { kind: 'token'; tokenHash: string }
  | { kind: 'session'; accessToken: string; refreshToken: string }
  | { kind: 'expired' }

export const RESET_PATH = '/reset-password'

export function parseRecoveryLink(hash: string): RecoveryLink | null {
  const params = new URLSearchParams(hash.replace(/^#/, ''))
  const tokenHash = params.get('token_hash')
  if (tokenHash) return { kind: 'token', tokenHash }
  const accessToken = params.get('access_token')
  const refreshToken = params.get('refresh_token')
  if (accessToken && refreshToken && params.get('type') === 'recovery') {
    return { kind: 'session', accessToken, refreshToken }
  }
  return params.has('error') || params.has('error_code') ? { kind: 'expired' } : null
}

/**
 * Supabase redirects to the Site URL when the reset page isn't on its
 * allow list. Run before the app starts, so those links still work.
 */
export function routeRecoveryLink() {
  const { pathname, hash } = window.location
  if (pathname !== RESET_PATH && parseRecoveryLink(hash)?.kind === 'session') {
    window.history.replaceState(null, '', RESET_PATH + hash)
  }
}

export async function sendPasswordReset(email: string): Promise<void> {
  const { error } = await getSupabase().auth.resetPasswordForEmail(email, {
    redirectTo: window.location.origin + RESET_PATH,
  })
  if (error) throw error
}

/** Uses the link up and signs its owner in. Only then can the password be changed. */
export async function openRecoveryLink(link: Exclude<RecoveryLink, { kind: 'expired' }>): Promise<void> {
  const { auth } = getSupabase()
  const { error } =
    link.kind === 'token'
      ? await auth.verifyOtp({ token_hash: link.tokenHash, type: 'recovery' })
      : await auth.setSession({ access_token: link.accessToken, refresh_token: link.refreshToken })
  if (error) throw error
}

export async function changePassword(password: string): Promise<void> {
  const { error } = await getSupabase().auth.updateUser({ password })
  if (error) throw error
}
