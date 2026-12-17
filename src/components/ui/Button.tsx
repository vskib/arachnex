import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { LoaderCircle } from '@/components/ui/icons'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'sos'

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-signal text-abyss hover:bg-signal-hover',
  secondary: 'border border-line-strong text-white hover:border-cyan hover:bg-panel',
  ghost: 'text-silver hover:text-white hover:bg-panel',
  danger: 'border border-alert/60 text-alert hover:bg-alert/10',
  // The only solid red button. Don't use it for anything but sending an SOS.
  sos: 'bg-alert text-white hover:brightness-110',
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  loading?: boolean
  icon?: ReactNode
  fullWidth?: boolean
}

export function Button({
  variant = 'primary',
  loading = false,
  icon,
  fullWidth = false,
  disabled,
  children,
  className = '',
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-ctl px-4 text-sm font-medium transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-55 ${VARIANTS[variant]} ${fullWidth ? 'w-full' : ''} ${className}`}
      {...rest}
    >
      {loading ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : icon}
      {children}
    </button>
  )
}
