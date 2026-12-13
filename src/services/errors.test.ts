import { describe, expect, it } from 'vitest'
import { describeError } from './errors'
import { sharingModeOf } from './circle'

describe('describeError', () => {
  it('maps invitation codes to actionable messages', () => {
    expect(describeError({ code: 'AX410', message: 'Invitation expired' })).toMatch(/expired.*new link/i)
    expect(describeError({ code: 'AX411', message: 'Invitation revoked' })).toMatch(/cancelled/i)
    expect(describeError({ code: 'AX412', message: 'Invitation already used' })).toMatch(/already been used/i)
  })

  it('uses the server wording for validation, conflict and limit errors', () => {
    expect(describeError({ code: 'AX409', message: 'Owners can’t leave while others are in the circle' })).toBe(
      'Owners can’t leave while others are in the circle.',
    )
    expect(describeError({ code: 'AX429', message: 'This circle is full' })).toBe('This circle is full.')
  })

  it('recognises network failures', () => {
    expect(describeError({ message: 'TypeError: Failed to fetch' })).toMatch(/connection/i)
  })

  it('never throws on unknown input', () => {
    expect(describeError(undefined)).toMatch(/something went wrong/i)
    expect(describeError('boom')).toMatch(/something went wrong/i)
  })
})

describe('sharingModeOf', () => {
  it('derives on / paused / off', () => {
    expect(sharingModeOf({ enabled: true, paused_at: null })).toBe('on')
    expect(sharingModeOf({ enabled: false, paused_at: '2026-12-11T00:00:00Z' })).toBe('paused')
    expect(sharingModeOf({ enabled: false, paused_at: null })).toBe('off')
    expect(sharingModeOf(undefined)).toBe('off')
  })
})
