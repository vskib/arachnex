import { afterEach, describe, expect, it, vi } from 'vitest'

const b64 = (o: object) => btoa(JSON.stringify(o)).replace(/=+$/, '')
const jwt = (role: string) => `${b64({ alg: 'HS256' })}.${b64({ role })}.sig`

async function load(key: string) {
  vi.resetModules()
  vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co')
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', key)
  return import('./supabase')
}

describe('getSupabase', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('refuses to start with a service-role key in the browser', async () => {
    const { getSupabase } = await load(jwt('service_role'))
    expect(() => getSupabase()).toThrow(/service-role/)
  })

  it('refuses a new-style secret key too', async () => {
    const { getSupabase } = await load('sb_secret_abc123')
    expect(() => getSupabase()).toThrow(/secret key/)
  })

  it('accepts an anon key', async () => {
    const { getSupabase, isSupabaseConfigured } = await load(jwt('anon'))
    expect(isSupabaseConfigured).toBe(true)
    expect(() => getSupabase()).not.toThrow()
  })

  it('accepts new-style publishable keys', async () => {
    const { getSupabase } = await load('sb_publishable_abc123')
    expect(() => getSupabase()).not.toThrow()
  })
})
