import { useEffect } from 'react'
import { Link, Outlet, useLocation } from 'react-router'
import { ArrowLeft } from 'lucide-react'
import { Logo } from '@/components/brand/Logo'
import { CornerWeb, RedWeb } from '@/components/brand/webs'
import { Sunrise } from '@/components/landing/Sunrise'
import '@/styles/landing.css'

/**
 * Sign-in screens. Phones: a web in the corner, the form near the top so the
 * keyboard doesn't cover it, and the skyline below. Wide screens move the web
 * and tagline to their own half.
 */
export function AuthLayout() {
  // Coming from further down a long page, start at the top.
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0) // newer browsers return a promise, which mustn't reach React
  }, [pathname])

  return (
    <div className="flex min-h-dvh bg-abyss">
      <div className="relative hidden flex-1 overflow-hidden border-r border-line lg:block">
        <RedWeb />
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

      <div className="relative flex w-full min-w-0 flex-col overflow-hidden supports-[overflow:clip]:overflow-clip px-5 sm:px-10 lg:w-[30rem] lg:shrink-0 lg:pb-8">
        <div className="lg:hidden">
          <CornerWeb />
        </div>
        <header className="safe-top relative flex h-16 shrink-0 items-center justify-between">
          <Link
            to="/"
            className="-ml-2 inline-flex min-h-11 items-center gap-2 rounded-ctl px-2 font-medium text-silver hover:text-white"
          >
            <ArrowLeft className="size-5" aria-hidden="true" />
            Back
          </Link>
          <Logo size={24} />
        </header>
        <div className="relative mx-auto w-full max-w-sm pt-10 lg:my-auto lg:py-10">
          <Outlet />
        </div>
        <div className="auth-city lg:hidden">
          <Sunrise />
        </div>
      </div>
    </div>
  )
}
