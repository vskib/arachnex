import { forwardRef, useId, type InputHTMLAttributes } from 'react'

interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  error?: string
  hint?: string
}

export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(function TextField(
  { label, error, hint, id, className = '', ...rest },
  ref,
) {
  const autoId = useId()
  const inputId = id ?? autoId
  const describedBy = error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined

  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label htmlFor={inputId} className="text-sm font-medium text-white">
        {label}
      </label>
      <input
        ref={ref}
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={`min-h-11 rounded-ctl border bg-deep px-3 text-base text-white placeholder:text-silver/60 transition-colors focus:outline-none focus-visible:outline-none ${
          error ? 'border-alert focus:border-alert' : 'border-line-strong focus:border-cyan'
        }`}
        {...rest}
      />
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
