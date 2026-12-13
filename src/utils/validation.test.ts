import { describe, expect, it } from 'vitest'
import { coordinatesSchema, registerSchema, usernameSchema } from './validation'

const valid = {
  displayName: 'Alice',
  username: 'alice_01',
  email: 'Alice@Example.com ',
  password: 'correct horse',
  confirmPassword: 'correct horse',
  agree: true,
}

describe('usernameSchema', () => {
  it('normalises case and whitespace', () => {
    expect(usernameSchema.parse('  Alice_01 ')).toBe('alice_01')
  })
  it.each(['ab', 'has space', 'dash-name', 'x'.repeat(25), 'émile'])('rejects %s', (u) => {
    expect(usernameSchema.safeParse(u).success).toBe(false)
  })
})

describe('registerSchema', () => {
  it('accepts a valid signup and normalises email', () => {
    const r = registerSchema.parse(valid)
    expect(r.email).toBe('alice@example.com')
  })
  it('rejects mismatched passwords on the confirm field', () => {
    const r = registerSchema.safeParse({ ...valid, confirmPassword: 'other' })
    expect(r.success).toBe(false)
    expect(r.error?.issues[0]?.path).toEqual(['confirmPassword'])
  })
  it('rejects short passwords', () => {
    expect(registerSchema.safeParse({ ...valid, password: 'short', confirmPassword: 'short' }).success).toBe(false)
  })
  it('rejects blank display names', () => {
    expect(registerSchema.safeParse({ ...valid, displayName: '   ' }).success).toBe(false)
  })
})

describe('coordinatesSchema', () => {
  it('accepts real coordinates', () => {
    expect(coordinatesSchema.safeParse({ latitude: 14.55, longitude: 121.02, accuracy: 10 }).success).toBe(true)
  })
  it.each([
    { latitude: 91, longitude: 0, accuracy: 5 },
    { latitude: 0, longitude: -181, accuracy: 5 },
    { latitude: Number.NaN, longitude: 0, accuracy: 5 },
    { latitude: 0, longitude: 0, accuracy: -1 },
  ])('rejects out-of-range %o', (c) => {
    expect(coordinatesSchema.safeParse(c).success).toBe(false)
  })
})
