import { describe, expect, it } from 'vitest'
import { readBattery } from './battery'

describe('readBattery', () => {
  it('turns the browser’s 0 to 1 level into a whole percent', async () => {
    const nav = { getBattery: async () => ({ level: 0.043, charging: false }) }
    await expect(readBattery(nav)).resolves.toEqual({ pct: 4, charging: false })
  })
  it('keeps an empty battery as 0, not as no reading', async () => {
    const nav = { getBattery: async () => ({ level: 0, charging: true }) }
    await expect(readBattery(nav)).resolves.toEqual({ pct: 0, charging: true })
  })
  it('is null where the browser has no battery API', async () => {
    await expect(readBattery({})).resolves.toBeNull()
  })
  it('is null when the browser refuses', async () => {
    const nav = { getBattery: () => Promise.reject(new Error('NotAllowedError')) }
    await expect(readBattery(nav)).resolves.toBeNull()
  })
  it('gives up if the browser never answers, so the location can still be sent', async () => {
    const nav = { getBattery: () => new Promise(() => {}) }
    await expect(readBattery(nav, 10)).resolves.toBeNull()
  })
  it('is null for a level that isn’t a number', async () => {
    const nav = { getBattery: async () => ({ level: NaN, charging: false }) }
    await expect(readBattery(nav)).resolves.toBeNull()
  })
})
