import { ownAvatarUrl } from '@/utils/avatarUrl'
import { initials } from '@/utils/formatting'
import { FACE_RADIUS, frameShapes, toFrameId, type FrameId } from './avatarFrames'

interface AvatarProps {
  name: string
  url?: string | null
  size?: number
  /** The person's chosen border; anything unknown is drawn plain. */
  frame?: string | null
}

/** The border alone, filling its positioned parent. */
export function FrameArt({ frame, className = '' }: { frame: FrameId; className?: string }) {
  return (
    <svg viewBox="-50 -50 100 100" className={`absolute inset-0 size-full ${className}`} aria-hidden="true">
      {frameShapes(frame).map((s, i) => (
        <path
          key={i}
          d={s.d}
          fill={s.fill ?? 'none'}
          stroke={s.stroke}
          strokeWidth={s.width}
          strokeLinejoin="round"
        />
      ))}
    </svg>
  )
}

export function Avatar({ name, url, size = 36, frame }: AvatarProps) {
  const id = toFrameId(frame)
  if (id === 'plain') return <Face name={name} url={url} size={size} ring />
  // The border reaches a little past `size`; the face shrinks to make room.
  const box = size * 1.16
  return (
    <span
      className="relative grid shrink-0 place-items-center"
      style={{ width: box, height: box, margin: (size - box) / 2 }}
      aria-hidden="true"
    >
      <FrameArt frame={id} />
      <span className="relative flex">
        <Face name={name} url={url} size={(box * FACE_RADIUS) / 50} />
      </span>
    </span>
  )
}

function Face({ name, url, size, ring = false }: { name: string; url?: string | null; size: number; ring?: boolean }) {
  const style = { width: size, height: size }
  const border = ring ? 'ring-1 ring-line-strong' : ''
  const src = ownAvatarUrl(url)
  if (src) return <img src={src} alt="" style={style} className={`shrink-0 rounded-full object-cover ${border}`} />
  return (
    <span
      style={{ ...style, fontSize: size * 0.38 }}
      className={`inline-flex shrink-0 items-center justify-center rounded-full bg-panel font-medium ${ring ? 'text-cyan' : 'text-white'} ${border}`}
      aria-hidden="true"
    >
      {initials(name)}
    </span>
  )
}
