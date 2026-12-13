import type { AuthError } from '@supabase/supabase-js'
import { getSupabase } from './supabase'
import { queryClient } from './queryClient'
import { useAuthStore } from '@/stores/authStore'
import { useCircleStore } from '@/stores/circleStore'
import { LEGAL_VERSION } from '@/legal/laws'
import { forgetAccount } from './accounts'
import { clearPendingInvite } from './invitation'
import { stopTracking } from './location'
import { disconnectPush } from './push'
import type { LoginInput, RegisterInput } from '@/utils/validation'
import type { ProfileRow } from '@/types/database'

/** Map Supabase auth errors to messages that tell the user what to do. */
export function describeAuthError(error: AuthError | Error): string {
  const msg = error.message.toLowerCase()
  if (msg.includes('invalid login credentials')) return 'Email or password is incorrect.'
  if (msg.includes('token has expired or is invalid')) return 'That code is wrong or has expired. Check it, or send a new one.'
  if (msg.includes('you can only request this after')) return 'Wait a minute before asking for another email.'
  if (msg.includes('already registered') || msg.includes('already been registered'))
    return 'An account with this email already exists. Sign in instead.'
  if (msg.includes('username') && msg.includes('taken')) return 'That username is taken. Try another.'
  if (msg.includes('database error saving new user'))
    return 'That username is taken or invalid. Try another.'
  if (msg.includes('rate limit')) return 'Too many attempts. Wait a minute and try again.'
  if (msg.includes('failed to fetch') || msg.includes('network'))
    return 'Can’t reach the server. Check your connection and try again.'
  return error.message
}

/** Signed up, but the emailed code was never entered. */
export function isEmailUnconfirmed(error: unknown): boolean {
  return error instanceof Error && /email not confirmed/i.test(error.message)
}

/** Returns the id of the account signed in to. */
export async function signIn({ email, password }: LoginInput): Promise<string> {
  const { data, error } = await getSupabase().auth.signInWithPassword({ email, password })
  if (error) throw error
  return data.user.id
}

/**
 * Creates the auth user. The handle_new_user() trigger creates the
 * profiles row from the metadata in the same transaction, so a taken
 * username fails the whole signup instead of leaving a half-made account.
 * Returns whether the user must confirm their email before signing in.
 */
export async function signUp(input: RegisterInput): Promise<{ needsConfirmation: boolean }> {
  const { data, error } = await getSupabase().auth.signUp({
    email: input.email,
    password: input.password,
    options: {
      data: { username: input.username, display_name: input.displayName, agreed_to: LEGAL_VERSION },
      emailRedirectTo: `${window.location.origin}/login`,
    },
  })
  if (error) throw error
  return { needsConfirmation: !data.session }
}

/** Checks the emailed code. Success also signs the person in. */
export async function confirmEmail(email: string, code: string): Promise<void> {
  const { error } = await getSupabase().auth.verifyOtp({ email, token: code, type: 'email' })
  if (error) throw error
}

export async function resendCode(email: string): Promise<void> {
  const { error } = await getSupabase().auth.resend({ type: 'signup', email })
  if (error) throw error
}

/**
 * Signs out on this device only (other devices stay signed in) and removes
 * every piece of private state held in the tab: cached queries (profiles,
 * circles, locations), stores, the remembered circle selection and any
 * pending invitation. Other accounts saved on this device stay saved.
 */
export async function signOut() {
  // Stop sending this device's location before the session goes away.
  stopTracking()
  // Also while still signed in, so the server forgets this device.
  await disconnectPush()
  const userId = useAuthStore.getState().session?.user.id
  if (userId) forgetAccount(userId)
  const { error } = await getSupabase().auth.signOut({ scope: 'local' })
  queryClient.clear()
  useAuthStore.getState().reset()
  useCircleStore.getState().reset()
  clearPendingInvite()
  sessionStorage.clear()
  if (error) throw error
}

export async function fetchOwnProfile(userId: string): Promise<ProfileRow> {
  const { data, error } = await getSupabase().from('profiles').select('*').eq('id', userId).maybeSingle()
  if (error) throw error
  if (data) return data

  // Every account has a profile, so either the account was deleted and this
  // device still holds its session, or the row was never created (see
  // migration 0009). Only the auth server knows which.
  const { error: userError } = await getSupabase().auth.getUser()
  if (userError?.code === 'user_not_found') {
    await signOut()
    throw new Error('This account no longer exists.')
  }
  throw new Error('Your account is missing its profile. Ask whoever runs this app to apply the latest database update.')
}
