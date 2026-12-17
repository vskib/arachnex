import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate } from 'react-router'
import { Button } from '@/components/ui/Button'
import { useOpenAlerts } from '@/hooks/useAlerts'
import { useAuth } from '@/hooks/useAuth'
import { useTourStore } from '@/stores/tourStore'
import { TourArtwork } from './TourArtwork'
import { TOUR_STEPS } from './tourSteps'

const TUTORIAL_KEY = 'arx-first-time-tutorial-complete'

interface Box {
  top: number
  left: number
  width: number
  height: number
}

function findTarget(selector: string): Element | null {
  for (const el of document.querySelectorAll(selector)) {
    // Navigation exists twice (sidebar and tab bar); only one is displayed.
    const r = el.getBoundingClientRect()
    if (r.width > 0 && r.height > 0) return el
  }
  return null
}

/** Where the target is now, followed as the page loads, scrolls or resizes. */
function useTargetBox(selector: string | undefined): Box | null {
  const [found, setFound] = useState<{ selector: string; box: Box } | null>(null)
  useLayoutEffect(() => {
    if (!selector) return
    let scrolledTo: Element | null = null
    const measure = () => {
      const el = findTarget(selector)
      if (!el) return setFound(null)
      if (el !== scrolledTo) {
        scrolledTo = el
        el.scrollIntoView?.({ block: 'nearest' })
      }
      const r = el.getBoundingClientRect()
      const box = { top: r.top, left: r.left, width: r.width, height: r.height }
      setFound((old) =>
        old && old.selector === selector && JSON.stringify(old.box) === JSON.stringify(box) ? old : { selector, box },
      )
    }
    measure()
    // Pages load their data after the route changes, so keep looking.
    const timer = window.setInterval(measure, 200)
    window.addEventListener('resize', measure)
    window.addEventListener('scroll', measure, true)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('resize', measure)
      window.removeEventListener('scroll', measure, true)
    }
  }, [selector])
  return found && found.selector === selector ? found.box : null
}

const GAP = 14
const EDGE = 12

function cardPosition(box: Box | null, cardHeight: number) {
  const vw = window.innerWidth
  const vh = window.innerHeight
  const width = Math.min(320, vw - EDGE * 2)
  if (!box) return { width, left: (vw - width) / 2, top: Math.max(EDGE, (vh - cardHeight) / 2) }
  const left = Math.min(Math.max(EDGE, box.left + box.width / 2 - width / 2), vw - width - EDGE)
  const below = box.top + box.height + GAP
  const above = box.top - GAP - cardHeight
  // A target that fills the screen leaves no room either side: sit on top of it.
  const top = below + cardHeight <= vh - EDGE ? below : above >= EDGE ? above : vh - cardHeight - 80
  return { width, left, top: Math.max(EDGE, top) }
}

/**
 * A guided tour of the real app: the screen dims, the thing to tap lights up,
 * and a card says what it's for. While it's open the app underneath is inert,
 * so nothing (least of all SOS) can be pressed by accident.
 */
export function FirstTimeTutorial() {
  const run = useTourStore((s) => s.run)
  const [open, setOpen] = useState(() => localStorage.getItem(TUTORIAL_KEY) !== 'true')
  const [index, setIndex] = useState(0)
  const [seenRun, setSeenRun] = useState(run)
  if (run !== seenRun) {
    setSeenRun(run)
    setIndex(0)
    setOpen(true)
  }

  const { user } = useAuth()
  const { data: alerts } = useOpenAlerts()
  // Someone needs help: the tour waits until that's been seen to.
  const emergency = alerts?.some(
    (a) => a.senderId !== user?.id && !a.acknowledgments.some((k) => k.userId === user?.id),
  )
  const visible = open && !emergency

  const navigate = useNavigate()
  const { pathname } = useLocation()
  const step = TOUR_STEPS[index]!
  const path = step.path
  useEffect(() => {
    if (visible && path && path !== pathname) void navigate(path)
  }, [visible, path, pathname, navigate])

  const box = useTargetBox(visible ? step.target : undefined)

  const card = useRef<HTMLDivElement>(null)
  const [cardHeight, setCardHeight] = useState(200)
  useLayoutEffect(() => {
    if (card.current?.offsetHeight) setCardHeight(card.current.offsetHeight)
  }, [visible, index])

  useEffect(() => {
    if (!visible) return
    const app = document.getElementById('root')
    app?.setAttribute('inert', '')
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      localStorage.setItem(TUTORIAL_KEY, 'true')
      setOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => {
      app?.removeAttribute('inert')
      document.removeEventListener('keydown', onKey)
    }
  }, [visible])

  useEffect(() => {
    if (visible) card.current?.focus()
  }, [visible, index])

  const titleId = useId()
  if (!visible) return null

  const finish = () => {
    localStorage.setItem(TUTORIAL_KEY, 'true')
    setOpen(false)
  }
  const last = index === TOUR_STEPS.length - 1
  const next = () => (last ? finish() : setIndex(index + 1))
  const hole = box && { top: box.top - 6, left: box.left - 6, width: box.width + 12, height: box.height + 12 }

  return createPortal(
    <div className="fixed inset-0 z-[100]">
      {hole ? (
        <div
          data-testid="tour-spotlight"
          aria-hidden="true"
          className="pointer-events-none fixed rounded-ctl border-2 border-cyan shadow-[0_0_0_9999px_rgb(0_0_0/0.72)] transition-all duration-300"
          style={hole}
        />
      ) : (
        <div aria-hidden="true" className="fixed inset-0 bg-black/72" />
      )}
      {hole && step.tap && (
        <button
          type="button"
          aria-label={`Tap here: ${step.tap}`}
          onClick={next}
          className="fixed cursor-pointer rounded-ctl"
          style={hole}
        />
      )}
      <div
        ref={card}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="fixed max-h-[calc(100dvh-1.5rem)] overflow-y-auto rounded-panel border border-line-strong bg-deep p-4 text-white shadow-xl outline-none"
        style={cardPosition(box, cardHeight)}
      >
        {step.art && <TourArtwork art={step.art} />}
        {index > 0 && !last && (
          <p className="text-xs text-cyan">{`${index} of ${TOUR_STEPS.length - 2}`}</p>
        )}
        <h2 id={titleId} className="mt-1 font-sans text-base font-semibold">
          {step.title}
        </h2>
        <p className="mt-1.5 text-sm leading-relaxed text-silver">{step.text}</p>
        <div className="mt-4 flex items-center justify-between gap-2">
          {last ? (
            <span />
          ) : (
            <Button variant="ghost" onClick={finish} className="-ml-2 px-2">
              Skip
            </Button>
          )}
          <div className="flex gap-2">
            {index > 0 && (
              <Button variant="secondary" onClick={() => setIndex(index - 1)}>
                Back
              </Button>
            )}
            <Button onClick={next}>{last ? 'Done' : index === 0 ? 'Show me around' : 'Next'}</Button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}
