import { useState } from 'react'
import { Link } from 'react-router'
import { ArrowLeftRight, ChevronDown, LogOut, UserRound } from '@/components/ui/icons'
import { Avatar } from '@/components/ui/Avatar'
import { useProfile } from '@/hooks/useAuth'
import { usePopover } from '@/hooks/usePopover'
import { describeAuthError, signOut } from '@/services/auth'

const ITEM = 'flex min-h-11 w-full items-center gap-3 px-4 text-left text-sm hover:bg-panel'

export function ProfileMenu() {
  const { data: profile } = useProfile()
  const { open, setOpen, ref } = usePopover<HTMLDivElement>()
  const [error, setError] = useState<string | null>(null)

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-label="Profile menu"
        className="flex min-h-11 items-center gap-1.5 rounded-ctl px-2 text-silver hover:bg-panel hover:text-white"
      >
        <Avatar name={profile?.display_name ?? '?'} url={profile?.avatar_url} frame={profile?.avatar_frame} size={30} />
        <ChevronDown className="size-4" aria-hidden="true" />
      </button>
      {open && (
        <div className="absolute top-12 right-0 z-50 w-56 rounded-panel border border-line-strong bg-deep py-1 shadow-xl">
          <Link to="/profile" onClick={() => setOpen(false)} className={ITEM}>
            <UserRound className="size-4 text-silver" aria-hidden="true" />
            Profile and settings
          </Link>
          <Link to="/profile/accounts" onClick={() => setOpen(false)} className={ITEM}>
            <ArrowLeftRight className="size-4 text-silver" aria-hidden="true" />
            Switch account
          </Link>
          <button
            type="button"
            className={ITEM}
            onClick={() => signOut().catch((err: Error) => setError(describeAuthError(err)))}
          >
            <LogOut className="size-4 text-silver" aria-hidden="true" />
            Sign out
          </button>
          {error && (
            <p role="alert" className="px-4 py-2 text-sm text-alert">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
