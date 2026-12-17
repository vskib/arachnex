import { useEffect, useRef, useState } from 'react'
import { ThreadLine } from '@/components/thread/ThreadLine'

const RUN_MS = 7000
/** What the run stands for: half an hour to get home. */
const MINUTES = 30

type Phase = 'waiting' | 'running' | 'snapped' | 'home'

function prefersStill() {
  return (
    document.documentElement.dataset.motion === 'reduce' ||
    typeof window.matchMedia !== 'function' ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
    typeof IntersectionObserver !== 'function'
  )
}

/** The safety thread, sped up: it runs once when scrolled to, and snaps unless you let go. */
export function ThreadDemo() {
  const [still] = useState(prefersStill)
  const [phase, setPhase] = useState<Phase>('waiting')
  const [progress, setProgress] = useState(0)
  const [run, setRun] = useState(0)
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (still || phase !== 'waiting' || !root.current) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setPhase('running')
      },
      { threshold: 0.8 },
    )
    observer.observe(root.current)
    return () => observer.disconnect()
  }, [still, phase])

  useEffect(() => {
    if (phase !== 'running') return
    const started = Date.now()
    const timer = window.setInterval(() => {
      const p = Math.min(1, (Date.now() - started) / RUN_MS)
      setProgress(p)
      if (p === 1) setPhase('snapped')
    }, 50)
    return () => window.clearInterval(timer)
  }, [phase, run])

  if (still) return <ThreadLine progress={1} snapped />

  const left = Math.ceil(MINUTES * (1 - progress))
  const replay = () => {
    setProgress(0)
    setRun((n) => n + 1)
    setPhase('running')
  }

  return (
    <div ref={root} className="thread-demo" data-phase={phase}>
      <ThreadLine key={run} progress={progress} snapped={phase === 'snapped'} released={phase === 'home'} />
      <div className="thread-demo-foot">
        <span aria-live="polite">
          {phase === 'snapped' ? 'Your circle is told to check on you' : phase === 'home' ? 'You’re home' : (
            <span aria-hidden="true">Home in {left} min</span>
          )}
        </span>
        {phase === 'snapped' || phase === 'home' ? (
          <button type="button" onClick={replay}>Play again</button>
        ) : (
          <button type="button" onClick={() => setPhase('home')}>Let go</button>
        )}
      </div>
    </div>
  )
}
