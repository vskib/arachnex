import { beforeEach, describe, expect, it, vi } from 'vitest'

const db = vi.hoisted(() => ({ rows: [] as object[], error: null as null | { code: string }, rpc: vi.fn(), calls: [] as [string, unknown[]][] }))
vi.mock('./supabase', () => ({
  getSupabase: () => {
    const chain: Record<string, unknown> = {}
    for (const name of ['from', 'select', 'gte', 'not', 'order', 'limit']) {
      chain[name] = (...args: unknown[]) => {
        db.calls.push([name, args])
        return chain
      }
    }
    chain.then = (resolve: (v: unknown) => void) => resolve({ data: db.error ? null : db.rows, error: db.error })
    chain.rpc = db.rpc
    return chain
  },
}))

import { latestAnnouncement, pinnedAnnouncement, safeLink, sendAnnouncement } from './announcements'

beforeEach(() => {
  db.rows = []
  db.error = null
  db.calls = []
  db.rpc.mockReset()
})

describe('latestAnnouncement', () => {
  it('asks only for the last 30 days, newest first', async () => {
    await latestAnnouncement()
    const since = db.calls.find(([n]) => n === 'gte')![1]
    expect(since[0]).toBe('created_at')
    const days = (Date.now() - new Date(since[1] as string).getTime()) / 86_400_000
    expect(days).toBeCloseTo(30, 1)
    expect(db.calls.find(([n]) => n === 'order')![1]).toEqual(['created_at', { ascending: false }])
  })

  it('maps a missing link to an empty one', async () => {
    db.rows = [{ id: 'a1', title: 'New APK', message: 'Out now', url: null, created_at: '2026-12-16T00:00:00Z' }]
    expect(await latestAnnouncement()).toEqual({ id: 'a1', title: 'New APK', message: 'Out now', links: [] })
  })

  it('puts the first link and the rest together, dropping unsafe ones', async () => {
    db.rows = [{ id: 'a1', title: 't', message: 'm', url: 'https://a.ph', more_urls: ['http://no', 'https://b.ph'] }]
    expect((await latestAnnouncement())?.links).toEqual(['https://a.ph', 'https://b.ph'])
  })

  it('is null when there is none', async () => {
    expect(await latestAnnouncement()).toBeNull()
  })
})

describe('pinnedAnnouncement', () => {
  it('is found whatever its age', async () => {
    db.rows = [{ id: 'p1', title: 'Rules', message: 'Read me', url: null, created_at: '2025-01-01T00:00:00Z' }]
    expect(await pinnedAnnouncement()).toEqual({ id: 'p1', title: 'Rules', message: 'Read me', links: [] })
    expect(db.calls.some(([n]) => n === 'gte')).toBe(false)
  })

  it('is null before the database has the column', async () => {
    db.error = { code: '42703' }
    expect(await pinnedAnnouncement()).toBeNull()
  })

  it('throws any other error', async () => {
    db.error = { code: '57014' }
    await expect(pinnedAnnouncement()).rejects.toMatchObject({ code: '57014' })
  })
})

describe('safeLink', () => {
  it('keeps https links only', () => {
    expect(safeLink('https://github.com/vskib/arachnex')).toBe('https://github.com/vskib/arachnex')
    expect(safeLink('javascript:alert(1)')).toBeNull()
    expect(safeLink('http://example.com')).toBeNull()
    expect(safeLink('')).toBeNull()
  })
})

describe('sendAnnouncement', () => {
  it('sends trimmed text and leaves out an empty link', async () => {
    db.rpc.mockResolvedValue({ data: 'a2', error: null })
    expect(await sendAnnouncement({ title: ' Hi ', message: ' There ', links: [' '] })).toBe('a2')
    expect(db.rpc).toHaveBeenCalledWith('send_announcement', { p_title: 'Hi', p_message: 'There', p_url: null })
  })

  it('sends extra links separately', async () => {
    db.rpc.mockResolvedValue({ data: 'a2', error: null })
    await sendAnnouncement({ title: 'Hi', message: 'There', links: ['https://a.ph', ' https://b.ph '] })
    expect(db.rpc).toHaveBeenCalledWith('send_announcement', {
      p_title: 'Hi', p_message: 'There', p_url: 'https://a.ph', p_more_urls: ['https://b.ph'],
    })
  })

  it('throws the database error', async () => {
    db.rpc.mockResolvedValue({ data: null, error: { code: 'AX403', message: 'Only the ARACHNEX developer can do that' } })
    await expect(sendAnnouncement({ title: 'a', message: 'b' })).rejects.toMatchObject({ code: 'AX403' })
  })
})
