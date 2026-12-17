import { getSupabase } from './supabase'
import type { Json } from '@/types/database'

/**
 * A wrong PIN comes back as a normal answer (so the server can count it);
 * this turns it into an error like any other.
 */
export function assertPinAccepted(result: Json | null, what = 'PIN'): void {
  const r = result as { ok?: boolean; tries_left?: number } | null
  if (r?.ok !== false) return
  const left = r.tries_left ?? 0
  const message =
    left > 0 ? `Wrong ${what}. ${left} ${left === 1 ? 'try' : 'tries'} left` : 'Too many wrong tries. Try again in 15 minutes'
  throw { code: left > 0 ? 'AX422' : 'AX429', message }
}

export async function hasThreadPin(): Promise<boolean> {
  const { data, error } = await getSupabase().rpc('has_thread_pin')
  if (error) throw error
  return data
}

export interface PinChange {
  /** null removes the PIN. */
  next: string | null
  current?: string
  /** Instead of `current`, when the PIN is forgotten. */
  password?: string
}

export async function setThreadPin({ next, current, password }: PinChange): Promise<void> {
  const { data, error } = await getSupabase().rpc('set_thread_pin', {
    p_new: next,
    p_current: current ?? null,
    p_password: password ?? null,
  })
  if (error) throw error
  assertPinAccepted(data, password ? 'password' : 'PIN')
}
