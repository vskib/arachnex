import { initials } from '@/utils/formatting'

interface AvatarProps {
  name: string
  url?: string | null
  size?: number
}

export function Avatar({ name, url, size = 36 }: AvatarProps) {
  const style = { width: size, height: size }
  if (url) {
    return <img src={url} alt="" style={style} className="shrink-0 rounded-full object-cover ring-1 ring-line-strong" />
  }
  return (
    <span
      style={{ ...style, fontSize: size * 0.38 }}
      className="inline-flex shrink-0 items-center justify-center rounded-full bg-panel font-medium text-cyan ring-1 ring-line-strong"
      aria-hidden="true"
    >
      {initials(name)}
    </span>
  )
}
