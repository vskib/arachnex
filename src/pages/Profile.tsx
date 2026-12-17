import { SkeletonForm, SkeletonRows } from '@/components/ui/Skeleton'
import { useEffect, useState, type ReactNode } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router'
import {
  Accessibility,
  Bell,
  ChevronLeft,
  ChevronRight,
  CirclePlay,
  Code,
  Lock,
  LogOut,
  MapPin,
  Siren,
  Star,
  UserPlus,
  Users,
  type IconType,
} from '@/components/ui/icons'
import { AccountList } from '@/components/auth/AccountList'
import { AccessibilitySettings, SosAlertSettings } from '@/components/profile/AccessibilitySettings'
import { AppRatingEditor } from '@/components/profile/AppRatingEditor'
import { BorderSection } from '@/components/profile/BorderSection'
import { DeleteAccount } from '@/components/profile/DeleteAccount'
import { DeveloperSection } from '@/components/profile/DeveloperSection'
import { NotificationPreferences } from '@/components/profile/NotificationPreferences'
import { PrivacySection } from '@/components/profile/PrivacySection'
import { ProfileEditor } from '@/components/profile/ProfileEditor'
import { ThreadPinSettings } from '@/components/profile/ThreadPinSettings'
import { SharingControls } from '@/components/circle/SharingControls'
import { BackgroundSharing } from '@/components/profile/BackgroundSharing'
import { Avatar } from '@/components/ui/Avatar'
import { Button } from '@/components/ui/Button'
import { Notice } from '@/components/ui/Notice'
import { useIsDeveloper } from '@/hooks/useAnnouncements'
import { useAuth, useProfile } from '@/hooks/useAuth'
import { useMyCircles, useMySharing } from '@/hooks/useCircle'
import type { RedirectState } from '@/routes/ProtectedRoute'
import { describeError } from '@/services/errors'
import { describeAuthError, signOut } from '@/services/auth'
import { useSirenStore } from '@/stores/sirenStore'
import { useTourStore } from '@/stores/tourStore'

/** Links from before Settings was split into pages. */
const OLD_HASHES: Record<string, string> = {
  '#border': '/profile/me#border',
  '#accounts': '/profile/accounts',
  '#notifications': '/profile/notifications',
}

const PAGE = 'mx-auto max-w-xl px-5 py-8 md:px-8 md:py-12'
const ROW =
  'flex min-h-13 w-full items-center gap-3 px-3.5 py-2 text-left font-medium text-white hover:bg-white/5'

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-5">
      <h2 className="font-sans text-sm font-medium text-silver">{title}</h2>
      <div className="mt-2 divide-y divide-line overflow-hidden rounded-panel border border-line bg-panel">
        {children}
      </div>
    </section>
  )
}

function Row({ to, icon: Icon, label, value }: { to: string; icon: IconType; label: string; value?: string }) {
  return (
    <Link to={to} className={ROW}>
      <Icon className="size-5 shrink-0 text-cyan" aria-hidden="true" />
      <span className="min-w-0 flex-1">{label}</span>
      {value && <span className="text-sm font-normal text-silver">{value}</span>}
      <ChevronRight className="size-4.5 shrink-0 text-silver" aria-hidden="true" />
    </Link>
  )
}

function SettingsHome() {
  const { data: profile, error } = useProfile()
  const sharing = useMySharing()
  const sound = useSirenStore((s) => s.enabled)
  const isDeveloper = useIsDeveloper().data === true
  const [signingOut, setSigningOut] = useState(false)
  const [signOutError, setSignOutError] = useState<string | null>(null)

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

  const sharingWith = Object.values(sharing.data ?? {}).filter((mode) => mode === 'on').length

  return (
    <div className={PAGE}>
      <h1 className="text-3xl">Settings</h1>

      {error && (
        <div className="mt-6">
          <Notice tone="error">Couldn’t load your profile: {describeError(error)}</Notice>
        </div>
      )}

      <Link
        to="/profile/me"
        className="mt-6 flex items-center gap-3.5 rounded-panel border border-line bg-panel p-3.5 hover:border-line-strong"
      >
        <Avatar name={profile?.display_name ?? '?'} url={profile?.avatar_url} frame={profile?.avatar_frame} size={52} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-lg font-semibold text-white">{profile?.display_name ?? 'Your profile'}</span>
          <span className="block text-sm text-silver">Edit photo, name and border</span>
        </span>
        <ChevronRight className="size-4.5 shrink-0 text-silver" aria-hidden="true" />
      </Link>

      <Group title="Safety">
        <Row
          to="/profile/sharing"
          icon={MapPin}
          label="Location sharing"
          value={sharing.data ? (sharingWith === 0 ? 'Off' : sharingWith === 1 ? '1 circle' : `${sharingWith} circles`) : undefined}
        />
        <Row to="/profile/sos" icon={Siren} label="SOS alerts" value={sound ? 'Sound on' : 'Sound off'} />
        <Row to="/profile/pin" icon={Lock} label="Safety thread PIN" />
      </Group>

      <Group title="App">
        <Row to="/profile/notifications" icon={Bell} label="Notifications" />
        <Row to="/profile/accessibility" icon={Accessibility} label="Accessibility" />
        <Row to="/profile/rate" icon={Star} label="Rate ARACHNEX" />
        <button type="button" className={ROW} onClick={() => useTourStore.getState().replay()}>
          <CirclePlay className="size-5 shrink-0 text-cyan" aria-hidden="true" />
          Replay tutorial
        </button>
      </Group>

      <Group title="Account">
        <Row to="/profile/privacy" icon={Lock} label="Privacy" />
        <Row to="/profile/accounts" icon={Users} label="Accounts on this device" />
      </Group>

      {isDeveloper && (
        <Group title="Only you see this">
          <Row to="/profile/developer" icon={Code} label="Developer" />
        </Group>
      )}

      <div className="mt-5 flex flex-col gap-3">
        {signOutError && <Notice tone="error">{signOutError}</Notice>}
        <Button
          variant="secondary"
          icon={<LogOut className="size-4" aria-hidden="true" />}
          loading={signingOut}
          onClick={handleSignOut}
        >
          Sign out
        </Button>
      </div>
    </div>
  )
}

function SubPage({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <div className={PAGE}>
      <Link to="/profile" className="-ml-2 inline-flex min-h-11 items-center gap-1 rounded-ctl px-2 text-sm text-silver hover:text-white">
        <ChevronLeft className="size-5" aria-hidden="true" />
        Settings
      </Link>
      {title && <h1 className="mt-1 text-3xl">{title}</h1>}
      {children}
    </div>
  )
}

function Me() {
  const { user } = useAuth()
  const { data: profile, isLoading, error } = useProfile()
  const { hash } = useLocation()
  const loaded = Boolean(profile)
  useEffect(() => {
    if (loaded && hash === '#border') document.getElementById('border')?.scrollIntoView()
  }, [loaded, hash])

  return (
    <SubPage title="Edit profile">
      {isLoading && <SkeletonForm label="Loading your profile" className="mt-6" />}
      {error && (
        <div className="mt-6">
          <Notice tone="error">Couldn’t load your profile: {describeError(error)}</Notice>
        </div>
      )}
      {profile && (
        <div className="mt-6">
          <div data-tour="profile-edit">
            <ProfileEditor key={profile.id} profile={profile} />
          </div>
          <div className="border-b border-line py-8">
            <BorderSection profile={profile} />
          </div>
          <dl className="divide-y divide-line">
            <div className="flex justify-between gap-4 py-4">
              <dt className="text-silver">Email</dt>
              <dd className="truncate text-white">{user?.email}</dd>
            </div>
            <div className="flex justify-between gap-4 py-4">
              <dt className="text-silver">Member since</dt>
              <dd className="text-white">
                {new Date(profile.created_at).toLocaleDateString(undefined, { dateStyle: 'medium' })}
              </dd>
            </div>
          </dl>
        </div>
      )}
    </SubPage>
  )
}

function Sharing() {
  const circles = useMyCircles()
  const sharing = useMySharing()
  return (
    <SubPage title="Location sharing">
      <p className="mt-2 text-sm text-silver">You choose separately for each circle. Joining a circle never turns it on.</p>
      {(circles.isError || sharing.isError) && (
        <div className="mt-3">
          <Notice tone="error">Couldn’t load your sharing settings. {describeError(circles.error ?? sharing.error)}</Notice>
        </div>
      )}
      {circles.data && circles.data.length === 0 && (
        <p className="mt-4 text-sm text-silver">You’re not in any circles yet.</p>
      )}
      {circles.data && sharing.data && circles.data.length > 0 && (
        <div className="mt-4 divide-y divide-line border-y border-line">
          {circles.data.map((c) => (
            <SharingControls key={c.id} circleId={c.id} circleName={c.name} mode={sharing.data[c.id] ?? 'off'} compact />
          ))}
        </div>
      )}
      <BackgroundSharing />
    </SubPage>
  )
}

function PrivacyPage() {
  const { user } = useAuth()
  const { data: profile } = useProfile()
  const sharing = useMySharing()
  return (
    <SubPage>
      <div className="-mt-6">{sharing.data && <PrivacySection sharing={sharing.data} />}</div>
      {user && profile && <DeleteAccount userId={user.id} username={profile.username} />}
    </SubPage>
  )
}

function Accounts() {
  const { user } = useAuth()
  const navigate = useNavigate()
  return (
    <SubPage title="Accounts on this device">
      <p className="mt-2 mb-4 text-sm text-silver">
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
    </SubPage>
  )
}

function Developer() {
  const { data, isLoading } = useIsDeveloper()
  if (isLoading) return <SubPage><SkeletonRows label="Loading" className="mt-6" /></SubPage>
  if (data !== true) return <Navigate to="/profile" replace />
  return (
    <SubPage>
      <DeveloperSection />
    </SubPage>
  )
}

function Rate() {
  const { user } = useAuth()
  return <SubPage>{user && <AppRatingEditor userId={user.id} />}</SubPage>
}

export default function Profile() {
  const { section } = useParams()
  const { hash } = useLocation()

  switch (section) {
    case undefined: {
      const moved = OLD_HASHES[hash]
      return moved ? <Navigate to={moved} replace /> : <SettingsHome />
    }
    case 'me':
      return <Me />
    case 'sharing':
      return <Sharing />
    case 'sos':
      return (
        <SubPage title="SOS alerts">
          <SosAlertSettings />
        </SubPage>
      )
    case 'pin':
      return (
        <SubPage title="Safety thread PIN">
          <ThreadPinSettings />
        </SubPage>
      )
    case 'notifications':
      return (
        <SubPage>
          <div className="-mt-6">
            <NotificationPreferences />
          </div>
        </SubPage>
      )
    case 'accessibility':
      return (
        <SubPage title="Accessibility">
          <AccessibilitySettings />
        </SubPage>
      )
    case 'rate':
      return <Rate />
    case 'privacy':
      return <PrivacyPage />
    case 'accounts':
      return <Accounts />
    case 'developer':
      return <Developer />
    default:
      return <Navigate to="/profile" replace />
  }
}
