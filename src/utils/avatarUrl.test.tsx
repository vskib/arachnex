import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from '@testing-library/react'
import type { MemberPresence } from '@/utils/presence'

const OWN = 'https://example.supabase.co/storage/v1/object/public/avatars/u1/a.jpg'
const ELSEWHERE = [
  'https://tracker.example/pixel.jpg',
  'https://other.supabase.co/storage/v1/object/public/avatars/u1/a.jpg',
  'https://example.supabase.co.evil.example/storage/v1/object/public/avatars/u1/a.jpg',
  'https://example.supabase.co@evil.example/storage/v1/object/public/avatars/u1/a.jpg',
  'javascript:alert(1)',
]

describe('photos hosted elsewhere', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co')
  })
  afterEach(() => vi.unstubAllEnvs())

  it('are never loaded in lists', async () => {
    const { Avatar } = await import('@/components/ui/Avatar')
    const images = (url: string) => render(<Avatar name="Mia" url={url} />).container.querySelectorAll('img').length
    expect(images(OWN)).toBe(1)
    for (const url of ELSEWHERE) expect(images(url), url).toBe(0)
  })

  it('are never loaded on the map', async () => {
    const { createMarkerElement, updateMarkerElement } = await import('@/components/map/markers')
    const images = (avatarUrl: string) => {
      const el = createMarkerElement(() => {})
      const person = { member: { displayName: 'Mia', avatarUrl }, location: null, freshness: 'live' }
      updateMarkerElement(el, person as unknown as MemberPresence, false, new Date())
      return el.querySelectorAll('img').length
    }
    expect(images(OWN)).toBe(1)
    for (const url of ELSEWHERE) expect(images(url), url).toBe(0)
  })
})
