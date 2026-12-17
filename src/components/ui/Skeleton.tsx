import type { ReactNode } from 'react'

/** One grey shape. Give it a size. */
export function Bone({ className = '' }: { className?: string }) {
  return <span aria-hidden="true" className={`block animate-pulse bg-panel motion-reduce:animate-none ${className.includes('rounded') ? '' : 'rounded-ctl'} ${className}`} />
}

function Loading({ label, className = '', children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <div role="status" className={className}>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  )
}

/** A list of people or events: a round icon and two lines of text each. */
export function SkeletonRows({ label, rows = 3, className = '' }: { label: string; rows?: number; className?: string }) {
  return (
    <Loading label={label} className={`space-y-4 ${className}`}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3">
          <Bone className="size-9 shrink-0 rounded-full" />
          <div className="flex-1 space-y-2">
            <Bone className="h-3.5 w-2/5" />
            <Bone className="h-3 w-3/5" />
          </div>
        </div>
      ))}
    </Loading>
  )
}

/** A short stack of lines and a control: cards, small forms. */
export function SkeletonForm({ label, className = '' }: { label: string; className?: string }) {
  return (
    <Loading label={label} className={`space-y-3 ${className}`}>
      <Bone className="h-6 w-1/2" />
      <Bone className="h-4 w-4/5" />
      <Bone className="h-11 w-full" />
    </Loading>
  )
}

/** A whole page: heading, then rows. */
export function SkeletonPage({ label }: { label: string }) {
  return (
    <div className="mx-auto w-full max-w-xl px-5 py-10 md:px-8">
      <Bone className="h-8 w-1/2" />
      <SkeletonRows label={label} rows={4} className="mt-8" />
    </div>
  )
}

/** Fills the space a map will take. */
export function SkeletonMap({ label, className = '' }: { label: string; className?: string }) {
  return (
    <Loading label={label} className={`size-full ${className}`}>
      <Bone className="size-full rounded-none" />
    </Loading>
  )
}
