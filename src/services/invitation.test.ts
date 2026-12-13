import { beforeEach, describe, expect, it } from 'vitest'
import {
  buildInvitationUrl,
  clearPendingInvite,
  formatCode,
  invitationState,
  parseCode,
  parseTokenFromHash,
  readPendingInvite,
  savePendingInvite,
} from './invitation'

const TOKEN = 'A'.repeat(20) + '-_' + 'b9'.repeat(10) + 'z' // 43 chars

describe('invitation links', () => {
  it('puts the token in the fragment so it never reaches the server', () => {
    expect(buildInvitationUrl(TOKEN, 'https://arachnex.app')).toBe(`https://arachnex.app/invite#${TOKEN}`)
  })

  it('parses only well-formed 43-char tokens', () => {
    expect(TOKEN).toHaveLength(43)
    expect(parseTokenFromHash(`#${TOKEN}`)).toBe(TOKEN)
    expect(parseTokenFromHash(TOKEN)).toBe(TOKEN)
    expect(parseTokenFromHash('#short')).toBeNull()
    expect(parseTokenFromHash(`#${TOKEN}x`)).toBeNull()
    expect(parseTokenFromHash(`#${TOKEN.slice(0, 42)}=`)).toBeNull()
    expect(parseTokenFromHash('')).toBeNull()
  })
})

describe('invitation codes', () => {
  it('reads a code however it was typed', () => {
    expect(parseCode('K7QM4XN0')).toBe('K7QM4XN0')
    expect(parseCode(' k7qm-4xno ')).toBe('K7QM4XN0')
    expect(parseCode('il00 0000')).toBe('11000000')
    expect(parseTokenFromHash('#K7QM4XN0')).toBe('K7QM4XN0')
  })

  it('rejects anything else', () => {
    for (const bad of ['', 'K7QM4XN', 'K7QM4XN00', 'K7QM4XNU', 'K7QM4XN!']) expect(parseCode(bad)).toBeNull()
  })

  it('is shown in two groups', () => expect(formatCode('K7QM4XN0')).toBe('K7QM-4XN0'))

  it('survives the sign-up detour', () => {
    savePendingInvite('K7QM4XN0')
    expect(readPendingInvite()).toBe('K7QM4XN0')
  })
})

describe('pending invitation storage', () => {
  beforeEach(() => localStorage.clear())

  it('round-trips a token', () => {
    savePendingInvite(TOKEN)
    expect(readPendingInvite()).toBe(TOKEN)
    clearPendingInvite()
    expect(readPendingInvite()).toBeNull()
  })

  it('expires after 24 hours and cleans up', () => {
    const t0 = 1_000_000
    savePendingInvite(TOKEN, t0)
    expect(readPendingInvite(t0 + 23 * 3_600_000)).toBe(TOKEN)
    expect(readPendingInvite(t0 + 25 * 3_600_000)).toBeNull()
    expect(localStorage.getItem('arx-pending-invite')).toBeNull()
  })

  it('ignores tampered or corrupt values', () => {
    localStorage.setItem('arx-pending-invite', JSON.stringify({ token: '<script>', savedAt: Date.now() }))
    expect(readPendingInvite()).toBeNull()
    localStorage.setItem('arx-pending-invite', '{not json')
    expect(readPendingInvite()).toBeNull()
  })
})

describe('invitationState', () => {
  const now = new Date('2026-12-11T00:00:00Z')
  const base = { status: 'active' as const, uses: 0, max_uses: 1, expires_at: '2026-12-12T00:00:00Z' }

  it('derives open / used / expired / cancelled', () => {
    expect(invitationState(base, now)).toBe('active')
    expect(invitationState({ ...base, uses: 1 }, now)).toBe('used')
    expect(invitationState({ ...base, status: 'exhausted' }, now)).toBe('used')
    expect(invitationState({ ...base, expires_at: '2026-12-10T00:00:00Z' }, now)).toBe('expired')
    expect(invitationState({ ...base, status: 'revoked' }, now)).toBe('revoked')
  })

  it('reports cancelled before expired', () => {
    expect(invitationState({ ...base, status: 'revoked', expires_at: '2026-01-01T00:00:00Z' }, now)).toBe('revoked')
  })
})
