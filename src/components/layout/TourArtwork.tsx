import { useEffect, useRef } from 'react'
import { LOOP_S, STILL_S, TOUR_SCENES, type TourArt } from './tourScenes'

function motionReduced() {
  return (
    document.documentElement.dataset.motion === 'reduce' ||
    (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false)
  )
}

/** A looping illustration for a tutorial step. Decorative: the step's text says the same thing. */
export function TourArtwork({ art }: { art: TourArt }) {
  const svg = useRef<SVGSVGElement>(null)
  useEffect(() => {
    const el = svg.current
    if (!el) return
    // The markup is built from constants in tourScenes, never from user data.
    const paint = (t: number) => {
      el.innerHTML = TOUR_SCENES[art](t)
    }
    if (motionReduced()) return paint(STILL_S)
    paint(0)
    let start: number | null = null
    let frame = requestAnimationFrame(function tick(now) {
      start ??= now
      paint(((now - start) / 1000) % LOOP_S)
      frame = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(frame)
  }, [art])
  return (
    <svg
      ref={svg}
      data-testid={`tour-art-${art}`}
      viewBox="0 0 292 228"
      aria-hidden="true"
      className="mx-auto mb-3 block aspect-[292/228] max-h-[38dvh] w-full rounded-ctl bg-abyss"
    />
  )
}
