import { useId } from 'react'

interface ToggleProps {
  label: string
  hint?: string
  checked: boolean
  disabled?: boolean
  onChange: (checked: boolean) => void
}

export function Toggle({ label, hint, checked, disabled, onChange }: ToggleProps) {
  const id = useId()
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <div className="min-w-0">
        <p id={id} className="text-white">
          {label}
        </p>
        {hint && (
          <p id={`${id}-hint`} className="text-sm text-silver">
            {hint}
          </p>
        )}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={id}
        aria-describedby={hint ? `${id}-hint` : undefined}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className="grid h-11 w-12 shrink-0 place-items-center disabled:cursor-not-allowed disabled:opacity-50"
      >
        <span
          className={`flex h-6 w-11 items-center rounded-full border px-0.5 transition-colors ${
            checked ? 'border-signal bg-signal' : 'border-silver/60 bg-abyss'
          }`}
        >
          <span
            className={`size-4.5 rounded-full transition-transform ${checked ? 'translate-x-5 bg-white' : 'bg-silver'}`}
          />
        </span>
      </button>
    </div>
  )
}
