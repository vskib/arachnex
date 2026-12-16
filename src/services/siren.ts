/**
 * Three sharp beeps and a pause, made with Web Audio so there's no file to
 * download. Phones that can vibrate buzz along with it.
 * Browsers only allow sound after the person has touched the page: call
 * unlock() from a tap or key press first. The repeat is a looped buffer rather
 * than a timer, because background tabs slow timers down.
 */
const HZ = 1900
const BEEP_SECONDS = 0.28
const BEEP_EVERY_SECONDS = 0.45
const BEEPS = 3
const CYCLE_SECONDS = 2
/** On and off in ms, matching the beeps. */
const BUZZ = [280, 170, 280, 170, 280]
const VOLUME = 0.4
const RAMP_SECONDS = 0.03

let ctx: AudioContext | null = null
let buffer: AudioBuffer | null = null
let playing: { source: AudioBufferSourceNode; gain: GainNode } | null = null
let buzzing: ReturnType<typeof setInterval> | undefined

/** Android only: Safari has no vibration for websites. */
function buzz(pattern: number | number[]) {
  try {
    navigator.vibrate?.(pattern)
  } catch {
    // the sound is what matters
  }
}

function contextClass(): typeof AudioContext | undefined {
  return window.AudioContext ?? (window as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
}

function cycle(audio: AudioContext): AudioBuffer {
  const rate = audio.sampleRate
  const per = Math.floor(rate * BEEP_SECONDS)
  const fade = Math.floor(rate * 0.008)
  const out = audio.createBuffer(1, rate * CYCLE_SECONDS, rate)
  const data = out.getChannelData(0)
  for (let beep = 0; beep < BEEPS; beep++) {
    const start = Math.floor(rate * BEEP_EVERY_SECONDS * beep)
    for (let i = 0; i < per; i++) {
      const edge = Math.min(1, i / fade, (per - i) / fade)
      data[start + i] = Math.sin((2 * Math.PI * HZ * i) / rate) * edge
    }
  }
  return out
}

export const siren = {
  /** Call from a user gesture. False if this browser can't play sound. */
  unlock(): boolean {
    const Context = contextClass()
    if (!Context) return false
    try {
      ctx ??= new Context()
      // Lets Safari play with the ringer switch off, where it's supported.
      const session = (navigator as { audioSession?: { type: string } }).audioSession
      if (session) session.type = 'playback'
      if (ctx.state !== 'running') void ctx.resume().catch(() => {})
      return true
    } catch (err) {
      console.error('[siren] no audio', err)
      return false
    }
  },

  /**
   * Try to get sound without a tap. Chrome allows it for an app installed to
   * the home screen; elsewhere resume() just hangs until someone taps.
   */
  async autoplay(): Promise<boolean> {
    if (!this.unlock() || !ctx) return false
    if (ctx.state !== 'running') {
      await Promise.race([ctx.resume().catch(() => {}), new Promise((r) => setTimeout(r, 1500))])
    }
    return this.ready()
  },

  /** Whether a sound started now would be heard. */
  ready(): boolean {
    return ctx?.state === 'running'
  },

  /** Buzz now rather than on the next beat: Android drops buzzes from before the first full tap. */
  nudge(): void {
    if (playing) buzz(BUZZ)
  },

  start(): void {
    if (!ctx || playing) return
    if (ctx.state !== 'running') void ctx.resume().catch(() => {})
    buffer ??= cycle(ctx)
    const source = ctx.createBufferSource()
    const gain = ctx.createGain()
    source.buffer = buffer
    source.loop = true
    gain.gain.setValueAtTime(0, ctx.currentTime)
    gain.gain.linearRampToValueAtTime(VOLUME, ctx.currentTime + RAMP_SECONDS)
    source.connect(gain)
    gain.connect(ctx.destination)
    source.start()
    playing = { source, gain }
    buzz(BUZZ)
    buzzing = setInterval(() => buzz(BUZZ), CYCLE_SECONDS * 1000)
  },

  stop(): void {
    if (!ctx || !playing) return
    const { source, gain } = playing
    playing = null
    clearInterval(buzzing)
    buzz(0)
    gain.gain.setValueAtTime(VOLUME, ctx.currentTime)
    gain.gain.linearRampToValueAtTime(0, ctx.currentTime + RAMP_SECONDS)
    source.stop(ctx.currentTime + RAMP_SECONDS)
  },
}
