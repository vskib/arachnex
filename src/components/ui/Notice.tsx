import type { ReactNode } from 'react'
import { CircleAlert, CircleCheck, Info } from '@/components/ui/icons'

type Tone = 'info' | 'success' | 'error'

const TONES: Record<Tone, { cls: string; Icon: typeof Info }> = {
  info: { cls: 'border-line-strong text-white', Icon: Info },
  success: { cls: 'border-cyan/50 text-white', Icon: CircleCheck },
  error: { cls: 'border-alert/60 text-white', Icon: CircleAlert },
}

export function Notice({ tone = 'info', children }: { tone?: Tone; children: ReactNode }) {
  const { cls, Icon } = TONES[tone]
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`flex gap-2.5 rounded-panel border bg-deep px-3 py-2.5 text-sm ${cls}`}
    >
      <Icon
        className={`mt-0.5 size-4 shrink-0 ${tone === 'error' ? 'text-alert' : 'text-cyan'}`}
        aria-hidden="true"
      />
      <div>{children}</div>
    </div>
  )
}
