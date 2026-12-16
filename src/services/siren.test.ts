import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const sources: { loop: boolean; start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn> }[] = []

class FakeContext {
  state = 'running'
  currentTime = 0
  sampleRate = 8000
  destination = {}
  resume = vi.fn(async () => {})
  createBuffer(_channels: number, length: number) {
    const data = new Float32Array(length)
    return { getChannelData: () => data }
  }
  createBufferSource() {
    const source = { loop: false, buffer: null, connect: vi.fn(), disconnect: vi.fn(), start: vi.fn(), stop: vi.fn() }
    sources.push(source)
    return source
  }
  createGain() {
    return {
      connect: vi.fn(),
      disconnect: vi.fn(),
      gain: { value: 0, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() },
    }
  }
}

async function load() {
  vi.resetModules()
  return import('./siren')
}

beforeEach(() => {
  sources.length = 0
  vi.stubGlobal('AudioContext', FakeContext)
})
afterEach(() => vi.unstubAllGlobals())

describe('siren', () => {
  it('makes no sound before it is unlocked by a tap', async () => {
    const { siren } = await load()
    siren.start()
    expect(sources).toHaveLength(0)
  })

  it('loops one source once unlocked, however often start is called', async () => {
    const { siren } = await load()
    expect(siren.unlock()).toBe(true)
    siren.start()
    siren.start()
    expect(sources).toHaveLength(1)
    expect(sources[0]!.loop).toBe(true)
    expect(sources[0]!.start).toHaveBeenCalledTimes(1)
  })

  it('stops, and can ring again', async () => {
    const { siren } = await load()
    siren.unlock()
    siren.start()
    siren.stop()
    expect(sources[0]!.stop).toHaveBeenCalledTimes(1)
    siren.start()
    expect(sources).toHaveLength(2)
  })

  it('does nothing in a browser without Web Audio', async () => {
    vi.stubGlobal('AudioContext', undefined)
    const { siren } = await load()
    expect(siren.unlock()).toBe(false)
    expect(() => siren.start()).not.toThrow()
  })
})
