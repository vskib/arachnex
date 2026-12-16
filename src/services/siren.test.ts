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

  it('beeps three times, then pauses', async () => {
    let buffer: Float32Array<ArrayBuffer> | null = null
    vi.spyOn(FakeContext.prototype, 'createBuffer').mockImplementation((_c: number, length: number) => {
      buffer = new Float32Array(length)
      return { getChannelData: () => buffer! }
    })
    const { siren } = await load()
    siren.unlock()
    siren.start()
    const data = buffer! as Float32Array<ArrayBuffer>
    const loud = (from: number, to: number) => data.slice(from * 8000, to * 8000).some((v) => Math.abs(v) > 0.2)
    expect(data).toHaveLength(16000)
    expect([loud(0.05, 0.25), loud(0.5, 0.7), loud(0.95, 1.15)]).toEqual([true, true, true])
    expect([loud(0.3, 0.44), loud(0.75, 0.89), loud(1.2, 2)]).toEqual([false, false, false])
  })

  it('vibrates for as long as it rings', async () => {
    vi.useFakeTimers()
    const vibrate = vi.fn()
    vi.stubGlobal('navigator', { vibrate })
    const { siren } = await load()
    siren.unlock()
    siren.start()
    expect(vibrate).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(4000)
    expect(vibrate).toHaveBeenCalledTimes(3)
    siren.stop()
    expect(vibrate).toHaveBeenLastCalledWith(0)
    vi.advanceTimersByTime(6000)
    expect(vibrate).toHaveBeenCalledTimes(4)
    vi.useRealTimers()
  })

  it('still rings on a phone that can’t vibrate', async () => {
    vi.stubGlobal('navigator', {})
    const { siren } = await load()
    siren.unlock()
    expect(() => {
      siren.start()
      siren.stop()
    }).not.toThrow()
    expect(sources).toHaveLength(1)
  })

  it('does nothing in a browser without Web Audio', async () => {
    vi.stubGlobal('AudioContext', undefined)
    const { siren } = await load()
    expect(siren.unlock()).toBe(false)
    expect(() => siren.start()).not.toThrow()
  })
})


describe('siren helpers', () => {
  it('is ready only once unlocked with audio running', async () => {
    const { siren } = await load()
    expect(siren.ready()).toBe(false)
    siren.unlock()
    expect(siren.ready()).toBe(true)
  })

  it('nudge buzzes right away, but only while ringing', async () => {
    const vibrate = vi.fn()
    vi.stubGlobal('navigator', { vibrate })
    const { siren } = await load()
    siren.unlock()
    siren.nudge()
    expect(vibrate).not.toHaveBeenCalled()
    siren.start()
    siren.nudge()
    expect(vibrate).toHaveBeenCalledTimes(2)
    siren.stop()
  })
})

describe('siren autoplay', () => {
  const suspended = (resume: () => Promise<void>) =>
    vi.stubGlobal(
      'AudioContext',
      class extends FakeContext {
        state = 'suspended'
        resume = vi.fn(async () => {
          await resume()
          this.state = 'running'
        })
      },
    )

  it('is true when the browser lets audio start without a tap', async () => {
    suspended(async () => {})
    const { siren } = await load()
    await expect(siren.autoplay()).resolves.toBe(true)
  })

  it('is false when the browser holds audio back', async () => {
    vi.useFakeTimers()
    suspended(() => new Promise(() => {}))
    const { siren } = await load()
    const result = siren.autoplay()
    await vi.advanceTimersByTimeAsync(2000)
    await expect(result).resolves.toBe(false)
    vi.useRealTimers()
  })
})
