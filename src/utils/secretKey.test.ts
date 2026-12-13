import { describe, expect, it } from 'vitest'
import { isSecretKey } from './secretKey'

const b64 = (o: object) => btoa(JSON.stringify(o)).replace(/=+$/, '')
const jwt = (role: string) => `${b64({ alg: 'HS256' })}.${b64({ role })}.sig`

describe('isSecretKey', () => {
  it('spots keys that bypass row level security, and database addresses', () => {
    for (const v of [jwt('service_role'), 'sb_secret_abc123', ' sb_secret_abc123', 'postgresql://postgres:pw@db.example:5432/postgres'])
      expect(isSecretKey(v), v).toBe(true)
  })

  it('lets public values through', () => {
    for (const v of [jwt('anon'), 'sb_publishable_abc123', 'https://example.supabase.co', 'me@example.com', 'true', ''])
      expect(isSecretKey(v), v).toBe(false)
  })
})
