import { useEffect, useId, useRef, type ReactNode } from 'react'
import { X } from '@/components/ui/icons'

interface DialogProps {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
  /** Red accent for destructive confirmations. */
  tone?: 'default' | 'danger'
}

/**
 * Modal built on the native <dialog> element: the browser provides focus
 * trapping, Escape to close, inert background and the top layer.
 */
export function Dialog({ open, onClose, title, children, tone = 'default' }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (open && !el.open) {
      if (typeof el.showModal === 'function') el.showModal()
      else el.setAttribute('open', '')
    }
    if (!open && el.open) {
      if (typeof el.close === 'function') el.close()
      else el.removeAttribute('open')
    }
  }, [open])

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        // Click on the backdrop (the dialog element itself) closes it.
        if (e.target === ref.current) onClose()
      }}
      className={`m-auto w-[calc(100%-2rem)] max-w-md rounded-panel border bg-deep p-0 text-white backdrop:bg-abyss/80 ${
        tone === 'danger' ? 'border-alert/50' : 'border-line-strong'
      }`}
    >
      {open && (
        <div className="p-5 sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <h2 id={titleId} className="text-xl">
              {title}
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="-mr-2 -mt-1 rounded-ctl p-2 text-silver hover:bg-panel hover:text-white"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>
          <div className="mt-3">{children}</div>
        </div>
      )}
    </dialog>
  )
}
