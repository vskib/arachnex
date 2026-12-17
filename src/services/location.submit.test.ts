import { afterEach, describe, expect, it, vi } from 'vitest'

const rpc = vi.hoisted(() => vi.fn())
vi.mock('./supabase', () => ({ getSupabase: () => ({ rpc }) }))

import { submitLocation } from './location'

const fix = { latitude: 13.6, longitude: 123.2, accuracy: 10, speed: null, heading: null, recordedAt: new Date() }

describe('submitLocation and battery', () => {
  afterEach(() => {
    delete (navigator as { getBattery?: unknown }).getBattery
    rpc.mockReset()
  })

  it('sends the battery level and charging state with the location', async () => {
    Object.assign(navigator, { getBattery: async () => ({ level: 0.04, charging: true }) })
    rpc.mockResolvedValue({ data: { accepted: true, circles: 1 }, error: null })
    await submitLocation(fix)
    expect(rpc).toHaveBeenCalledWith('submit_location', expect.objectContaining({ p_battery: 4, p_charging: true }))
  })

  it('still sends the location, without battery, when the phone won’t say', async () => {
    Object.assign(navigator, { getBattery: () => Promise.reject(new Error('no')) })
    rpc.mockResolvedValue({ data: { accepted: true, circles: 1 }, error: null })
    await expect(submitLocation(fix)).resolves.toEqual({ accepted: true, circles: 1 })
    const args = rpc.mock.calls[0]![1] as Record<string, unknown>
    expect(args).toMatchObject({ p_latitude: 13.6 })
    expect(args).not.toHaveProperty('p_battery')
    expect(args).not.toHaveProperty('p_charging')
  })
})
