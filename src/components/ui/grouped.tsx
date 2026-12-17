import { useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { ChevronRight, type IconType } from '@/components/ui/icons'

/* The grouped lists of Settings, My circle and Activity: a small title over one card of rows. */

export const CARD = 'divide-y divide-line overflow-hidden rounded-panel border border-line bg-panel'
export const GROUP_TITLE = 'font-sans text-sm font-medium text-silver'
export const ROW =
  'flex min-h-13 w-full items-center gap-3 px-3.5 py-2 text-left font-medium text-white hover:bg-white/5 disabled:opacity-50'

export function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-5" aria-label={title}>
      <h2 className={GROUP_TITLE}>{title}</h2>
      <div className={`mt-2 ${CARD}`}>{children}</div>
    </section>
  )
}

interface RowButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: IconType
  label: string
  sub?: ReactNode
  open?: boolean
}

export function RowButton({ icon: Icon, label, sub, open, ...rest }: RowButtonProps) {
  return (
    <button type="button" className={ROW} aria-expanded={open} {...rest}>
      <Icon className="size-5 shrink-0 text-cyan" aria-hidden="true" />
      <span className="min-w-0 flex-1">
        {label}
        {sub && <span className="block text-sm font-normal text-silver">{sub}</span>}
      </span>
      <ChevronRight
        className={`size-4.5 shrink-0 text-silver transition-transform ${open ? 'rotate-90' : ''}`}
        aria-hidden="true"
      />
    </button>
  )
}

/** A row that opens its content underneath. */
export function Disclosure({
  icon,
  label,
  sub,
  defaultOpen = false,
  children,
}: {
  icon: IconType
  label: string
  sub?: ReactNode
  defaultOpen?: boolean
  children: ReactNode
}) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div>
      <RowButton icon={icon} label={label} sub={sub} open={open} onClick={() => setOpen(!open)} />
      {open && <div className="border-t border-line bg-deep">{children}</div>}
    </div>
  )
}
