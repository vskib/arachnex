import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { LogOut, UserPlus } from 'lucide-react'
import { AccountList } from '@/components/auth/AccountList'
import { BorderSection } from '@/components/profile/BorderSection'
import { DeleteAccount } from '@/components/profile/DeleteAccount'
import { NotificationPreferences } from '@/components/profile/NotificationPreferences'
import { PrivacySection } from '@/components/profile/PrivacySection'
import { ProfileEditor } from '@/components/profile/ProfileEditor'
import { Button } from '@/components/ui/Button'
import { Notice } from '@/components/ui/Notice'
import { useAuth, useProfile } from '@/hooks/useAuth'
import { useMyCircles, useMySharing } from '@/hooks/useCircle'
import { SharingControls } from '@/components/circle/SharingControls'
import type { RedirectState } from '@/routes/ProtectedRoute'
import { describeError } from '@/services/errors'
import { describeAuthError, signOut } from '@/services/auth'
import { useTourStore } from '@/stores/tourStore'
import { AppRatingEditor } from '@/components/profile/AppRatingEditor'
import { DeveloperSection } from '@/components/profile/DeveloperSection'

export default function Profile() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const { data: profile, isLoading, error } = useProfile()
  const circles = useMyCircles()
  const sharing = useMySharing()
  const [signingOut, setSigningOut] = useState(false)
  const [signOutError, setSignOutError] = useState<string | null>(null)

  // The map and the profile menu link straight to these sections.
  const { hash } = useLocation()
  const loaded = Boolean(profile)
  useEffect(() => {
    if (loaded && (hash === '#border' || hash === '#accounts')) document.getElementById(hash.slice(1))?.scrollIntoView()
  }, [loaded, hash])

  async function handleSignOut() {
    setSigningOut(true)
    setSignOutError(null)
    try {
      await signOut()
    } catch (err) {
      // Local state is already cleared; the server-side session will expire.
      setSignOutError(describeAuthError(err as Error))
      setSigningOut(false)
    }
  }

  return (
    <div className="mx-auto max-w-xl px-5 py-8 md:px-8 md:py-12 lg:max-w-5xl">
      <h1 className="text-3xl">Profile</h1>

      {error && (
        <div className="mt-6">
          <Notice tone="error">Couldn’t load your profile: {describeError(error)}</Notice>
        </div>
      )}

      <div className="mt-8 grid grid-cols-1 gap-x-14 lg:grid-cols-2">
        <div>
          {isLoading && <p className="text-silver">Loading…</p>}
          {profile && <ProfileEditor key={profile.id} profile={profile} />}
          {user && <AppRatingEditor userId={user.id} />}
          {user && <DeveloperSection />}
          {profile && (
            <div className="border-b border-line py-8">
              <BorderSection profile={profile} />
        </div>
      )}

      <dl className="divide-y divide-line border-b border-line">
        <div className="flex justify-between gap-4 py-4">
          <dt className="text-silver">Email</dt>
          <dd className="truncate text-white">{user?.email}</dd>
        </div>
        <div className="flex justify-between gap-4 py-4">
          <dt className="text-silver">Member since</dt>
          <dd className="text-white">
            {profile ? new Date(profile.created_at).toLocaleDateString(undefined, { dateStyle: 'medium' }) : ''}
          </dd>
        </div>
      </dl>

        </div>
        <div>
          <section aria-labelledby="sharing-by-circle" className="mt-10 lg:mt-0">
            <h2 id="sharing-by-circle" className="text-xl">
              Location sharing
            </h2>
            <p className="mt-1 text-sm text-silver">You choose separately for each circle. Joining a circle never turns it on.</p>
            {(circles.isError || sharing.isError) && (
              <div className="mt-3">
                <Notice tone="error">Couldn’t load your sharing settings. {describeError(circles.error ?? sharing.error)}</Notice>
              </div>
            )}
            {circles.data && circles.data.length === 0 && (
              <p className="mt-4 text-sm text-silver">You’re not in any circles yet.</p>
            )}
            {circles.data && sharing.data && circles.data.length > 0 && (
              <div className="mt-2 divide-y divide-line border-y border-line">
                {circles.data.map((c) => (
                  <SharingControls key={c.id} circleId={c.id} circleName={c.name} mode={sharing.data[c.id] ?? 'off'} compact />
                ))}
              </div>
            )}
          </section>

          <NotificationPreferences />
          <Button variant="secondary" className="mt-4" onClick={() => useTourStore.getState().replay()}>
            Replay tutorial
          </Button>
          {sharing.data && <PrivacySection sharing={sharing.data} />}

          <section id="accounts" aria-labelledby="accounts-heading" className="mt-10 scroll-mt-6">
            <h2 id="accounts-heading" className="text-xl">
              Accounts on this device
            </h2>
            <p className="mt-1 mb-4 text-sm text-silver">
              Switch without typing a password. Anyone using this device can open the accounts you add. While you’re
              switched away, this device doesn’t update the other account’s location.
            </p>
            <AccountList action="Switch" />
            <Button
              variant="secondary"
              icon={<UserPlus className="size-4" aria-hidden="true" />}
              onClick={() => navigate('/login', { state: { addingFrom: user?.id } satisfies RedirectState })}
              className="mt-4"
            >
              Add another account
            </Button>
          </section>

          <div className="mt-10 flex flex-col gap-3">
            {signOutError && <Notice tone="error">{signOutError}</Notice>}
            <Button
              variant="secondary"
              icon={<LogOut className="size-4" aria-hidden="true" />}
              loading={signingOut}
              onClick={handleSignOut}
              className="self-start"
            >
              Sign out
            </Button>
          </div>

          {user && profile && <DeleteAccount userId={user.id} username={profile.username} />}
        </div>
      </div>
    </div>
  )
}
