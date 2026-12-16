/**
 * A two-tone siren made with Web Audio, so there's no file to download.
 * Browsers only allow sound after the person has touched the page: call
 * unlock() from a tap or key press first. The repeat is a looped buffer rather
 * than a timer, because background tabs slow timers down.
 */
const TONES_HZ = [740, 988]
const TONE_SECONDS = 0.55
const VOLUME = 0.4
const RAMP_SECONDS = 0.03

let ctx: AudioContext | null = null
let buffer: AudioBuffer | null = null
let playing: { source: AudioBufferSourceNode; gain: GainNode } | null = null

function contextClass(): typeof AudioContext | undefined {
  return window.AudioContext ?? (window as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
}

function cycle(audio: AudioContext): AudioBuffer {
  const per = Math.floor(audio.sampleRate * TONE_SECONDS)
  const fade = Math.floor(audio.sampleRate * 0.01)
  const out = audio.createBuffer(1, per * TONES_HZ.length, audio.sampleRate)
  const data = out.getChannelData(0)
  TONES_HZ.forEach((hz, tone) => {
    for (let i = 0; i < per; i++) {
      const edge = Math.min(1, i / fade, (per - i) / fade)
      data[tone * per + i] = Math.sin((2 * Math.PI * hz * i) / audio.sampleRate) * edge
    }
  })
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
  },

  stop(): void {
    if (!ctx || !playing) return
    const { source, gain } = playing
    playing = null
    gain.gain.setValueAtTime(VOLUME, ctx.currentTime)
    gain.gain.linearRampToValueAtTime(0, ctx.currentTime + RAMP_SECONDS)
    source.stop(ctx.currentTime + RAMP_SECONDS)
  },
}
