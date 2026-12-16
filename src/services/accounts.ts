import type { Session } from '@supabase/supabase-js'
import { isRejected } from './errors'
import { wipeOfflineCache } from './offlineCache'
import { createDetachedClient, getSupabase } from './supabase'

/**
 * Accounts signed in on this device, so people can switch without typing a
 * password. Each entry is as sensitive as the session supabase-js itself
 * keeps in localStorage. Signing out, or the server rejecting the session,
 * removes it. Always read from storage, never cached: another tab may have
 * renewed a token, and the old one stops working.
 */
export interface SavedAccount {
  userId: string
  email: string
  refreshToken: string
}

const KEY = 'arx-accounts'

export function listAccounts(): SavedAccount[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    if (!Array.isArray(parsed)) return []
    return (parsed as Partial<SavedAccount>[]).filter(
      (a): a is SavedAccount =>
        typeof a?.userId === 'string' && typeof a.email === 'string' && typeof a.refreshToken === 'string',
    )
  } catch {
    return []
  }
}

function write(accounts: SavedAccount[]) {
  try {
    if (accounts.length > 0) localStorage.setItem(KEY, JSON.stringify(accounts))
    else localStorage.removeItem(KEY)
  } catch {
    // Storage can be unavailable (private mode); switching then needs a password.
  }
}

/** Called with every new session, so the saved token is always the newest. */
export function rememberAccount(session: Session) {
  const account = { userId: session.user.id, email: session.user.email ?? '', refreshToken: session.refresh_token }
  const accounts = listAccounts()
  const i = accounts.findIndex((a) => a.userId === account.userId)
  if (i >= 0) accounts[i] = account
  else accounts.push(account)
  write(accounts)
}

export function forgetAccount(userId: string) {
  wipeOfflineCache(userId)
  write(listAccounts().filter((a) => a.userId !== userId))
}

/**
 * Signs in as another saved account. The token is renewed on a separate
 * client first: if the main one tried and was refused, it would sign out the
 * person who is signed in now. The auth listener clears the previous
 * account's data, and ProtectedRoute remounts the app, which stops its
 * location tracking.
 */
export async function switchAccount(userId: string): Promise<void> {
  const account = listAccounts().find((a) => a.userId === userId)
  if (!account) throw new Error('Sign in again to use this account.')
  const { data, error } = await createDetachedClient().auth.refreshSession({ refresh_token: account.refreshToken })
  if (error) {
    if (!isRejected(error)) throw error
    forgetAccount(userId)
    throw new Error(`${account.email} was signed out. Sign in again to use it.`)
  }
  if (!data.session) throw new Error('Couldn’t switch accounts. Try again.')
  rememberAccount(data.session) // the old token no longer works
  const { error: setError } = await getSupabase().auth.setSession(data.session)
  if (setError) throw setError
}

/** Removes a saved account, and ends its session on the server if it can be reached. */
export async function removeAccount(userId: string): Promise<void> {
  const account = listAccounts().find((a) => a.userId === userId)
  forgetAccount(userId)
  if (!account) return
  const client = createDetachedClient()
  const { data } = await client.auth.refreshSession({ refresh_token: account.refreshToken })
  if (data.session) await client.auth.signOut({ scope: 'local' })
}
