import { Outlet } from 'react-router'
import { Logo } from '@/components/brand/Logo'
import { WebBackdrop } from '@/components/brand/WebBackdrop'

/**
 * Sign-in screens. On wide screens the web grid fills the left half with
 * the tagline; on phones it sits faintly behind the form.
 */
export function AuthLayout() {
  return (
    <div className="relative flex min-h-full bg-abyss">
      <div className="relative hidden flex-1 overflow-hidden border-r border-line bg-deep lg:block">
        <WebBackdrop className="absolute inset-0 size-full" />
        <div className="absolute bottom-12 left-12 max-w-sm">
          <p className="font-display text-3xl leading-tight font-semibold tracking-[0.02em] text-white [font-stretch:112%]">
            Stay connected.
            <br />
            Stay close.
          </p>
          <p className="mt-4 text-silver">
            A private network for the people you care about. Invitation only, and you choose when to share.
          </p>
        </div>
      </div>

      <div className="relative flex w-full flex-col overflow-hidden lg:w-[30rem] lg:shrink-0">
        <WebBackdrop core={false} className="absolute -top-1/3 left-1/2 size-[48rem] -translate-x-1/2 opacity-60 lg:hidden" />
        <div className="safe-top relative px-6 pt-8 sm:px-10">
          <Logo size={28} />
        </div>
        <div className="relative flex flex-1 items-center px-6 py-10 sm:px-10">
          <div className="w-full max-w-sm">
            <Outlet />
          </div>
        </div>
      </div>
    </div>
  )
}
