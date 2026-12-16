import { useEffect, useRef } from 'react'

/** Points on the hanging thread: a curve from the knot (left) to the ring (right). */
const A = [14, 16] as const
const C = [160, 50] as const
const B = [300, 17] as const
const mix = (p: readonly [number, number], q: readonly [number, number], t: number) =>
  [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t] as const

interface ThreadLineProps {
  /** 0 when tied, 1 when due. */
  progress: number
  snapped: boolean
  /** Let go: the thread is cut and the spider drops away on its silk. */
  released?: boolean
  /** Called once, when the drop has finished. */
  onDone?: () => void
}

const SPIDER = (
  <>
    <path d="M-2-1-7-7-9-2M-1-2-3-9-6-10M2-1 7-7 9-2M1-2 3-9 6-10M-2 1-7 6-6 10M2 1 7 6 6 10M-1 2-3 8-2 12M1 2 3 8 2 12" />
    <ellipse cx="-2.5" rx="4" ry="3.2" fill="currentColor" />
    <circle cx="3" r="2.1" fill="currentColor" />
  </>
)

/**
 * The time you gave yourself, as a thread. A spider walks it and spins as it
 * goes; what's left is dashed. Decorative: the words beside it say the same.
 */
export function ThreadLine({ progress, snapped, released = false, onDone }: ThreadLineProps) {
  const t = Math.min(0.96, Math.max(0.05, progress))
  const spun = mix(A, C, t)
  const ahead = mix(C, B, t)
  const at = mix(spun, ahead, t)
  const cut = snapped || released
  const drop = useRef<SVGGElement>(null)
  const done = useRef(onDone)
  useEffect(() => {
    done.current = onDone
  })

  // The end of the drop, or 1.5 s at most: a hidden tab may never animate.
  useEffect(() => {
    if (!released) return
    let finished = false
    const finish = () => {
      if (finished) return
      finished = true
      done.current?.()
    }
    const el = drop.current
    const onEnd = (e: Event) => {
      if (e.target === el) finish()
    }
    el?.addEventListener('animationend', onEnd)
    const timer = window.setTimeout(finish, 1500)
    return () => {
      el?.removeEventListener('animationend', onEnd)
      window.clearTimeout(timer)
    }
  }, [released])

  return (
    <svg
      viewBox="0 0 320 62"
      className="w-full"
      overflow={released ? 'visible' : undefined}
      data-released={released ? 'true' : undefined}
      aria-hidden="true"
    >
      {cut ? (
        <g
          className={released ? 'thread-cut' : undefined}
          fill="none"
          stroke="var(--color-thread)"
          strokeWidth="2"
          strokeLinecap="round"
        >
          <path d={`M${A}C60 30 112 34 128 54M128 54l-5 3M128 54l1 6`} />
          <path d={`M${B}C276 24 222 22 206 47M206 47l5 4M206 47l-2 6`} />
        </g>
      ) : (
        <g fill="none" strokeWidth="2" strokeLinecap="round">
          <path d={`M${at}Q${ahead} ${B}`} stroke="var(--color-silver)" strokeWidth="1.25" strokeDasharray="1 5" />
          <path d={`M${A}Q${spun} ${at}`} stroke="var(--color-thread)" />
        </g>
      )}
      <circle cx={A[0]} cy={A[1]} r="4" fill="var(--color-abyss)" stroke="var(--color-thread)" strokeWidth="1.5" />
      <circle cx={B[0] + 6} cy={B[1] - 1} r="6" fill="none" stroke="currentColor" strokeWidth="2" />
      {released ? (
        <g transform={`translate(${at})`} stroke="currentColor" fill="none" strokeWidth="1.1" strokeLinecap="round">
          <line className="thread-silk" x1="0" y1="0" x2="0" y2="44" stroke="var(--color-silver)" strokeWidth="0.75" />
          <g
            className="thread-drop"
            data-spider-drop=""
            ref={drop}
          >
            {SPIDER}
          </g>
        </g>
      ) : (
        !snapped && (
          <g transform={`translate(${at})`} stroke="currentColor" fill="none" strokeWidth="1.1" strokeLinecap="round">
            {SPIDER}
          </g>
        )
      )}
    </svg>
  )
}
