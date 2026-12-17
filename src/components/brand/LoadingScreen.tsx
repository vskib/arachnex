import { useState, type CSSProperties } from 'react'
import { AssemblingLogo } from './AssemblingLogo'

// Startup shows this twice in a row (session, then map). The second one picks
// up where the first left off instead of taking the logo apart again.
let startedAt: number | null = null

export function LoadingScreen({ label = 'Connecting' }: { label?: string }) {
  const [elapsed] = useState(() => Math.round(performance.now() - (startedAt ??= performance.now())))
  return (
    <div
      className="flex h-full flex-col items-center justify-center gap-5 bg-abyss"
      style={{ '--ax-elapsed': `${-elapsed}ms` } as CSSProperties}
      role="status"
      aria-live="polite"
    >
      <AssemblingLogo size={112} />
      <p className="wordmark ax-label text-xs text-silver">{label}</p>
    </div>
  )
}
