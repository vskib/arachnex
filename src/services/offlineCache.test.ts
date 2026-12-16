import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { QueryClient } from '@tanstack/react-query'
import { closeOfflineCache, openOfflineCache, wipeOfflineCache } from './offlineCache'
import { forgetAccount } from './accounts'

const HOUR = 3_600_000
let qc: QueryClient

/** Close the app and open it again: empty memory, same phone storage. */
function reopen(userId = 'ana') {
  closeOfflineCache()
  qc.clear()
  qc = new QueryClient()
  openOfflineCache(qc, userId)
}
const save = () => vi.advanceTimersByTime(2000)
function fill(uid = 'ana') {
  qc.setQueryData(['circles', uid], [{ id: 'c1', name: 'Family' }])
  qc.setQueryData(['circle-members', 'c1'], [{ userId: 'ben' }])
  qc.setQueryData(['circle-locations', 'c1'], [{ userId: 'ben', latitude: 13.6 }])
  qc.setQueryData(['meetup', 'c1'], { available: true, meetup: null })
}

beforeEach(() => {
  vi.useFakeTimers()
  localStorage.clear()
  qc = new QueryClient()
  openOfflineCache(qc, 'ana')
})
afterEach(() => {
  closeOfflineCache()
  qc.clear()
  vi.useRealTimers()
})

describe('offline cache', () => {
  it('brings back circles, members, last locations and meet-ups', () => {
    fill()
    save()
    reopen()
    expect(qc.getQueryData(['circles', 'ana'])).toEqual([{ id: 'c1', name: 'Family' }])
    expect(qc.getQueryData(['circle-members', 'c1'])).toEqual([{ userId: 'ben' }])
    expect(qc.getQueryData(['circle-locations', 'c1'])).toEqual([{ userId: 'ben', latitude: 13.6 }])
    expect(qc.getQueryData(['meetup', 'c1'])).toEqual({ available: true, meetup: null })
  })

  it.each([
    [['alerts', 'open']],
    [['invitations', 'c1']],
    [['activity', 'c1']],
    [['notifications']],
    [['threads']],
  ])('never saves %j', (key) => {
    fill()
    qc.setQueryData(key, [{ secret: 'do-not-store' }])
    save()
    expect(JSON.stringify({ ...localStorage })).not.toContain('do-not-store')
    reopen()
    expect(qc.getQueryData(key)).toBeUndefined()
  })

  it('never shows one account’s circle to another', () => {
    fill()
    save()
    reopen('bea')
    expect(qc.getQueryCache().getAll()).toHaveLength(0)
  })

  it('expires after 24 hours, even if the app was reopened offline in between', () => {
    fill()
    save()
    vi.advanceTimersByTime(20 * HOUR)
    reopen()
    qc.setQueryData(['profile', 'ana'], { id: 'ana' }) // something else triggers a re-save
    save()
    vi.advanceTimersByTime(5 * HOUR)
    reopen()
    expect(qc.getQueryData(['circle-locations', 'c1'])).toBeUndefined()
    expect(qc.getQueryData(['profile', 'ana'])).toEqual({ id: 'ana' })
  })

  it('keeps saved data in memory for more than the default five minutes', () => {
    fill()
    save()
    reopen()
    vi.advanceTimersByTime(HOUR)
    expect(qc.getQueryData(['circle-members', 'c1'])).toBeDefined()
  })

  it('drops a circle I’m no longer in', () => {
    fill()
    save()
    qc.setQueryData(['circles', 'ana'], [])
    save()
    reopen()
    expect(qc.getQueryData(['circle-locations', 'c1'])).toBeUndefined()
  })

  it('wipes at once, and a save that was waiting doesn’t put it back', () => {
    fill()
    save()
    qc.setQueryData(['circle-locations', 'c1'], [{ userId: 'ben', latitude: 14 }])
    wipeOfflineCache('ana')
    expect(localStorage.length).toBe(0)
    save()
    expect(localStorage.length).toBe(0)
  })

  it('is wiped when the account is removed from the device', () => {
    fill()
    save()
    forgetAccount('ana')
    reopen()
    expect(qc.getQueryData(['circle-locations', 'c1'])).toBeUndefined()
  })

  it('saves straight away when the app goes to the background', () => {
    fill()
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    document.dispatchEvent(new Event('visibilitychange'))
    expect(localStorage.length).toBe(1)
    vi.restoreAllMocks()
  })

  it('survives a broken saved copy', () => {
    fill()
    save()
    const key = localStorage.key(0)!
    localStorage.setItem(key, '{nope')
    expect(() => reopen()).not.toThrow()
  })
})
