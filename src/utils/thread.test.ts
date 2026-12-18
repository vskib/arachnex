import { describe, expect, it } from 'vitest'
import type { SafetyThread } from '@/types/activity'
import {
  confirmedSnapped,
  hasSnapped,
  minutesUntil,
  nextOccurrence,
  threadProgress,
  threadTiming,
  timeFieldIn,
} from './thread'

const at = (h: number, m: number, s = 0) => new Date(2026, 11, 13, h, m, s)
const thread: SafetyThread = {
  id: 't',
  circleId: 'c',
  ownerId: 'ben',
  ownerName: 'Ben',
  ownerAvatarUrl: null,
  place: null,
  note: null,
  tiedAt: at(20, 0).toISOString(),
  dueAt: at(21, 0).toISOString(),
  checkingBy: null,
}

describe('safety threads', () => {
  it('snaps when due, and not before', () => {
    expect(hasSnapped(thread, at(20, 59, 59))).toBe(false)
    expect(hasSnapped(thread, at(21, 0))).toBe(true)
  })

  it('needs an answer from the server since it was due before raising the alarm', () => {
    expect(confirmedSnapped(thread, at(20, 59).getTime(), at(21, 5))).toBe(false)
    expect(confirmedSnapped(thread, at(21, 1).getTime(), at(21, 5))).toBe(true)
  })

  it('says how much time is left or how late it is', () => {
    expect(threadTiming(thread, at(20, 18))).toBe('42:00 left')
    expect(threadTiming(thread, at(20, 57, 15))).toBe('2:45 left')
    expect(threadTiming(thread, at(20, 59, 50))).toBe('0:10 left')
    expect(threadTiming(thread, at(22, 5))).toBe('1:05:00 late')
    expect(threadTiming(thread, at(23, 0))).toBe('2:00:00 late')
  })

  it('keeps progress between 0 and 1', () => {
    expect(threadProgress(thread, at(19, 0))).toBe(0)
    expect(threadProgress(thread, at(20, 30))).toBe(0.5)
    expect(threadProgress(thread, at(23, 0))).toBe(1)
  })

  it('reads a time that has passed today as tomorrow', () => {
    const now = at(22, 30)
    expect(nextOccurrence('23:15', now)).toEqual(at(23, 15))
    expect(nextOccurrence('01:00', now)).toEqual(new Date(2026, 11, 14, 1, 0))
    expect(nextOccurrence('', now)).toBeNull()
  })

  it('never asks the server for more than a day', () => {
    const now = at(22, 30, 20)
    expect(minutesUntil(nextOccurrence('22:30', now)!, now)).toBe(1440)
  })

  it('rounds quick times up to five minutes, across midnight', () => {
    expect(timeFieldIn(30, at(20, 1))).toBe('20:35')
    expect(timeFieldIn(60, at(23, 30))).toBe('00:30')
  })
})
