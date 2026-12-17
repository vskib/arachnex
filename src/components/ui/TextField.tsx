import { forwardRef, useId, useState, type InputHTMLAttributes } from 'react'
import { Eye, EyeOff } from '@/components/ui/icons'

interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  error?: string
  hint?: string
}

/** A labelled input. Password fields get a button to show what was typed. */
export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(function TextField(
  { label, error, hint, id, type, className = '', ...rest },
  ref,
) {
  const autoId = useId()
  const [shown, setShown] = useState(false)
  const isPassword = type === 'password'
  const inputId = id ?? autoId
  const describedBy = error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined

  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label htmlFor={inputId} className="text-sm font-medium text-white">
        {label}
      </label>
      <div className="relative flex flex-col">
        <input
          ref={ref}
          id={inputId}
          type={isPassword && shown ? 'text' : type}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          // Once shown it's ordinary text, which phones would capitalise and correct.
          {...(isPassword && { autoCapitalize: 'none', autoCorrect: 'off', spellCheck: false })}
          className={`min-h-11 rounded-ctl border bg-deep pl-3 ${isPassword ? 'pr-12' : 'pr-3'} text-base text-white placeholder:text-silver/60 transition-colors focus:outline-none focus-visible:outline-none ${
            error ? 'border-alert focus:border-alert' : 'border-line-strong focus:border-cyan'
          }`}
          {...rest}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShown(!shown)}
            aria-label={`${shown ? 'Hide' : 'Show'} ${label.toLowerCase()}`}
            className="absolute top-0 right-0 grid size-11 place-items-center rounded-ctl text-silver hover:text-white"
          >
            {shown ? <EyeOff className="size-5" aria-hidden="true" /> : <Eye className="size-5" aria-hidden="true" />}
          </button>
        )}
      </div>
      {error ? (
        <p id={`${inputId}-error`} className="text-sm text-alert">
          {error}
        </p>
      ) : hint ? (
        <p id={`${inputId}-hint`} className="text-sm text-silver">
          {hint}
        </p>
      ) : null}
    </div>
  )
})
