import { Bone } from '@/components/ui/Skeleton'
import { useId } from 'react'
import { ChevronsUpDown } from '@/components/ui/icons'
import { useSelectedCircle } from '@/hooks/useCircle'

/**
 * Native <select> on purpose: it gets the platform picker on iOS/Android,
 * full keyboard and screen-reader support, and no extra dependency.
 */
export function CircleSelector({ compact = false }: { compact?: boolean }) {
  const id = useId()
  const { circles, selected, selectCircle, isLoading, error } = useSelectedCircle()

  if (isLoading) return (
      <div role="status">
        <span className="sr-only">Loading circles</span>
        <Bone className={compact ? 'h-9 w-32' : 'h-10 w-full'} />
      </div>
    )
  if (error && circles.length === 0) {
    return compact ? null : <p className="text-sm text-silver">Couldn’t load your circles.</p>
  }
  if (circles.length === 0) return compact ? null : <p className="text-sm text-silver/80">You’re not in a circle yet.</p>

  return (
    <div className={compact ? '' : 'flex flex-col gap-1.5'}>
      <label htmlFor={id} className={compact ? 'sr-only' : 'font-sans text-xs font-medium text-silver'}>
        Circle
      </label>
      <div className="relative">
        <select
          id={id}
          value={selected?.id ?? ''}
          onChange={(e) => selectCircle(e.target.value)}
          className={`w-full appearance-none truncate rounded-ctl border border-line-strong bg-abyss pr-8 text-white focus:border-cyan focus:outline-none ${
            compact ? 'h-9 max-w-[11rem] pl-2.5 text-sm' : 'h-10 pl-3 text-sm'
          }`}
        >
          {circles.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <ChevronsUpDown
          className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-silver"
          aria-hidden="true"
        />
      </div>
    </div>
  )
}
