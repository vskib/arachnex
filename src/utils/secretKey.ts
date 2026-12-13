/**
 * Whether a value must never reach the browser. Used by the build, which
 * refuses to bundle one, and by the Supabase client as a last line of defence.
 */
export function isSecretKey(value: string): boolean {
  // New-style Supabase secret keys, and database addresses with a password.
  if (/^\s*(sb_secret_|postgres(ql)?:\/\/)/i.test(value)) return true
  // Old-style keys are JWTs that name their role.
  try {
    const part = (value.split('.')[1] ?? '').replace(/-/g, '+').replace(/_/g, '/')
    return (JSON.parse(atob(part)) as { role?: string } | null)?.role === 'service_role'
  } catch {
    return false // not a JWT
  }
}
