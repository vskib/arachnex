import type { SharingMode } from '@/types/database'

const STYLES: Record<SharingMode, { label: string; dot: string; text: string }> = {
  on: { label: 'Sharing', dot: 'bg-cyan', text: 'text-cyan' },
  paused: { label: 'Paused', dot: 'bg-silver', text: 'text-silver' },
  off: { label: 'Not sharing', dot: 'border border-silver/70', text: 'text-silver' },
}

export function SharingBadge({ mode }: { mode: SharingMode }) {
  const s = STYLES[mode]
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${s.text}`}>
      <span className={`size-2 rounded-full ${s.dot}`} aria-hidden="true" />
      {s.label}
    </span>
  )
}
