import { LocateFixed, Minus, Plus, Scan } from '@/components/ui/icons'
import type { ReactNode } from 'react'

interface MapControlsProps {
  onZoomIn: () => void
  onZoomOut: () => void
  onRecenter: (() => void) | null
  onFitAll: (() => void) | null
}

function Ctl({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="grid size-11 place-items-center text-white hover:bg-panel hover:text-cyan"
    >
      {children}
    </button>
  )
}

/** Floating map controls; 44px targets for touch. */
export function MapControls({ onZoomIn, onZoomOut, onRecenter, onFitAll }: MapControlsProps) {
  return (
    <div className="pointer-events-auto flex flex-col gap-2">
      <div className="flex flex-col divide-y divide-line overflow-hidden rounded-panel border border-line-strong bg-abyss/90 backdrop-blur">
        <Ctl label="Zoom in" onClick={onZoomIn}>
          <Plus className="size-4" aria-hidden="true" />
        </Ctl>
        <Ctl label="Zoom out" onClick={onZoomOut}>
          <Minus className="size-4" aria-hidden="true" />
        </Ctl>
      </div>
      {(onRecenter || onFitAll) && (
        <div className="flex flex-col divide-y divide-line overflow-hidden rounded-panel border border-line-strong bg-abyss/90 backdrop-blur">
          {onRecenter && (
            <Ctl label="Center on me" onClick={onRecenter}>
              <LocateFixed className="size-4" aria-hidden="true" />
            </Ctl>
          )}
          {onFitAll && (
            <Ctl label="Show everyone" onClick={onFitAll}>
              <Scan className="size-4" aria-hidden="true" />
            </Ctl>
          )}
        </div>
      )}
    </div>
  )
}
