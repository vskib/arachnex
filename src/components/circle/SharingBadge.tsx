import type { SharingMode } from '@/types/database'

const STYLES: Record<SharingMode, { label: string; dot: string; text: string }> = {
  on: { label: 'Sharing', dot: 'bg-white', text: 'text-white' },
  paused: { label: 'Paused', dot: 'bg-silver', text: 'text-silver' },
  off: { label: 'Not sharing', dot: 'border border-silver/70', text: 'text-silver' },
}

/** `live`: a recent location has arrived. Sharing being switched on isn't enough for green. */
export function SharingBadge({ mode, live = false }: { mode: SharingMode; live?: boolean }) {
  const s = mode === 'on' && live ? { label: 'Sharing', dot: 'bg-live', text: 'text-live' } : STYLES[mode]
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${s.text}`}>
      <span className={`size-2 rounded-full ${s.dot}`} aria-hidden="true" />
      {s.label}
    </span>
  )
}
