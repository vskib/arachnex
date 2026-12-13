import { describe, expect, it } from 'vitest'
import { notifiableTypes } from './activity'
import { DEFAULT_SETTINGS } from './notification'

describe('notifiableTypes', () => {
  it('always includes SOS alerts, even with everything switched off', () => {
    expect(notifiableTypes({ members: false, checkIns: false, sharing: false, seenAt: null })).toEqual([
      'sos_created',
      'sos_acknowledged',
      'sos_resolved',
      'sos_cancelled',
    ])
  })
  it('leaves sharing changes out by default', () => {
    const types = notifiableTypes(DEFAULT_SETTINGS)
    expect(types).toContain('member_joined')
    expect(types).toContain('check_in')
    expect(types).not.toContain('sharing_paused')
  })
})
