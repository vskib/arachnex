import { useEffect } from 'react'
import { Link, Outlet, useLocation } from 'react-router'
import { ArrowLeft } from 'lucide-react'
import { Logo } from '@/components/brand/Logo'
import { SuitWeb } from '@/components/landing/scenery'
import '@/styles/landing.css'

/**
 * Sign-in screens. Phones: back button, then the form near the top so the
 * keyboard doesn't cover it. Wide screens add the web and tagline on the left.
 */
export function AuthLayout() {
  // Coming from further down a long page, start at the top.
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0) // newer browsers return a promise, which mustn't reach React
  }, [pathname])

  return (
    <div className="flex min-h-dvh bg-abyss">
      <div className="landing relative hidden flex-1 overflow-hidden border-r border-line lg:block">
        <SuitWeb />
        <div className="absolute bottom-12 left-12 max-w-lg">
          <p className="font-display text-7xl leading-[0.9] font-extrabold text-white [font-stretch:75%]">
            Stay connected.
            <br />
            Stay close.
          </p>
          <p className="mt-5 max-w-sm text-silver">
            A private network for the people you care about. Invitation only, and you choose when to share.
          </p>
        </div>
      </div>

      <div className="flex w-full min-w-0 flex-col px-5 pb-[calc(env(safe-area-inset-bottom)+2rem)] sm:px-10 lg:w-[30rem] lg:shrink-0">
        <header className="safe-top flex h-16 shrink-0 items-center justify-between">
          <Link
            to="/"
            className="-ml-2 inline-flex min-h-11 items-center gap-2 rounded-ctl px-2 font-medium text-silver hover:text-white"
          >
            <ArrowLeft className="size-5" aria-hidden="true" />
            Back
          </Link>
          <Logo size={24} />
        </header>
        <div className="mx-auto w-full max-w-sm pt-8 sm:my-auto sm:py-10">
          <Outlet />
        </div>
      </div>
    </div>
  )
}
