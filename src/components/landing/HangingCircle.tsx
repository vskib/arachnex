import type { CSSProperties } from 'react'
import { FrameArt } from '@/components/ui/Avatar'
import type { FrameId } from '@/components/ui/avatarFrames'
import { initials } from '@/utils/formatting'

interface Person {
  name: string
  /** Where the thread is tied, and how long it is: % of the box. */
  x: number
  length: number
  frame: FrameId
}

const PEOPLE: Person[] = [
  { name: 'Ben', x: 14, length: 50, frame: 'midnight' },
  { name: 'Mama', x: 36, length: 72, frame: 'web' },
  { name: 'You', x: 62, length: 84, frame: 'suit' },
  { name: 'Papa', x: 86, length: 56, frame: 'legs' },
]

/** The circle, hanging from threads. They come down once on load, then stay still. */
export function HangingCircle({ myFrame }: { myFrame: FrameId }) {
  return (
    <div className="hc" aria-hidden="true">
      {PEOPLE.map((p, i) => (
        <div
          key={p.name}
          className="hc-thread"
          data-name={p.name}
          style={{ left: `${p.x}%`, height: `${p.length}%`, animationDelay: `${200 + i * 90}ms` } as CSSProperties}
        >
          <div className="hc-person">
            <FrameArt frame={p.name === 'You' ? myFrame : p.frame} />
            <span className="hc-face">{p.name === 'You' ? 'You' : initials(p.name)}</span>
          </div>
        </div>
      ))}
    </div>
  )
}
