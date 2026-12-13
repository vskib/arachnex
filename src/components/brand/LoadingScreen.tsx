import { LogoMark } from './Logo'

export function LoadingScreen({ label = 'Connecting' }: { label?: string }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-5 bg-abyss" role="status" aria-live="polite">
      <LogoMark size={72} scanning />
      <p className="wordmark text-xs text-silver">{label}</p>
    </div>
  )
}
