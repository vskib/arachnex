import { SkeletonPage, SkeletonRows } from '@/components/ui/Skeleton'
import { useOnline } from '@/hooks/useOnline'
import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { MailPlus, MapPin, Pencil, Plus, UserPlus, UsersRound } from '@/components/ui/icons'
import { Disclosure, Group, RowButton } from '@/components/ui/grouped'
import { Dialog } from '@/components/ui/Dialog'
import { Notice } from '@/components/ui/Notice'
import { CircleNameForm } from '@/components/circle/CircleNameForm'
import { InvitePanel } from '@/components/circle/InvitePanel'
import { JoinCodeForm } from '@/components/circle/JoinCodeForm'
import { LeaveCircle } from '@/components/circle/LeaveCircle'
import { MemberList } from '@/components/circle/MemberList'
import { PlacesSection } from '@/components/place/PlacesSection'
import { SharingControls } from '@/components/circle/SharingControls'
import { useAuth } from '@/hooks/useAuth'
import { useCircleMembers, useCreateCircle, useRenameCircle, useSelectedCircle } from '@/hooks/useCircle'
import { useCircleLocations, useNow } from '@/hooks/useLocation'
import { describeError } from '@/services/errors'
import { buildPresence } from '@/utils/presence'
import { canEditCircle, canManageInvitations } from '@/utils/permissions'

export interface CirclePageState {
  joined?: string
}

function NoCircle() {
  const navigate = useNavigate()
  const createCircle = useCreateCircle()
  return (
    <div className="mx-auto max-w-md px-5 py-12 md:py-20">
      <span className="inline-flex size-12 items-center justify-center rounded-full border border-line-strong text-cyan">
        <UsersRound className="size-5" aria-hidden="true" />
      </span>
      <h1 className="mt-5 text-3xl">Start your circle</h1>
      <p className="mt-2 text-silver">
        A circle is a private group, like your family or close friends. You decide who to invite, and everyone chooses
        for themselves whether to share their location.
      </p>
      <div className="mt-8" data-tour="circle-start">
        <CircleNameForm
          submitLabel="Create circle"
          onSubmit={(name) => createCircle.mutateAsync({ name })}
          hint="You can rename it later."
        />
      </div>
      <section aria-labelledby="join-heading" className="mt-10 border-t border-line pt-8">
        <h2 id="join-heading" className="text-xl">
          Been invited?
        </h2>
        <p className="mb-5 mt-1 text-sm text-silver">Enter the code you were sent, or open the link on this device.</p>
        <JoinCodeForm onCode={(code) => navigate(`/invite#${code}`)} />
      </section>
    </div>
  )
}

export default function Circle() {
  const { user } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const { circles, selected, isLoading, error } = useSelectedCircle()
  const online = useOnline()
  const members = useCircleMembers(selected?.id)
  const locations = useCircleLocations(selected?.id)
  const now = useNow(15_000)
  const createCircle = useCreateCircle()
  const renameCircle = useRenameCircle()
  const [dialog, setDialog] = useState<'create' | 'rename' | 'join' | null>(null)
  const joined = (location.state as CirclePageState | null)?.joined

  if (isLoading) {
    return <SkeletonPage label="Loading your circles" />
  }
  if (error) {
    return (
      <div className="mx-auto max-w-xl px-5 py-10">
        <Notice tone="error">Couldn’t load your circles. {describeError(error)}</Notice>
      </div>
    )
  }
  if (!selected || circles.length === 0 || !user) return <NoCircle />

  const me = members.data?.find((m) => m.userId === user.id)
  const isAdmin = canManageInvitations(selected.myRole)
  const liveIds = new Set(
    buildPresence(members.data ?? [], locations.data ?? [], user.id, now)
      .filter((p) => p.freshness === 'live')
      .map((p) => p.member.userId),
  )

  return (
    <div className="mx-auto max-w-xl px-5 py-6 md:px-8 md:py-10">
      {joined && (
        <div className="mb-6">
          <Notice tone="success">
            You joined {joined}. Your location isn’t shared until you turn it on below.{' '}
            <button
              type="button"
              className="text-cyan underline"
              onClick={() => navigate(location.pathname, { replace: true, state: null })}
            >
              Dismiss
            </button>
          </Notice>
        </div>
      )}

      <header>
        <h1 className="text-3xl break-words">{selected.name}</h1>
        <p className="mt-1 text-sm text-silver">
          You’re {selected.myRole === 'owner' ? 'the owner' : selected.myRole === 'admin' ? 'an admin' : 'a member'}
        </p>
      </header>

      {me && (
        <div data-tour="sharing">
        <Group title="Safety">
          <Disclosure
            key={selected.id}
            icon={MapPin}
            label="My location in this circle"
            defaultOpen={Boolean(joined)}
            sub={
              me.sharing === 'on' ? (
                <span className={liveIds.has(me.userId) ? 'text-live' : ''}>Sharing now</span>
              ) : me.sharing === 'paused' ? (
                'Paused'
              ) : (
                'Not sharing'
              )
            }
          >
            <SharingControls circleId={selected.id} circleName={selected.name} mode={me.sharing} bare />
          </Disclosure>
        </Group>
        </div>
      )}

      {members.isLoading && <SkeletonRows label="Loading members" className="mt-5" />}
      {members.isError && (online || !members.data) && (
        <div className="mt-5">
          <Notice tone="error">Couldn’t load members. {describeError(members.error)}</Notice>
        </div>
      )}
      {members.data && (
        <MemberList
          circleId={selected.id}
          circleName={selected.name}
          members={members.data}
          myUserId={user.id}
          myRole={selected.myRole}
          liveIds={liveIds}
        >
          {isAdmin ? (
            <div data-tour="invite">
              <Disclosure key={selected.id} icon={UserPlus} label="Invite someone">
                <InvitePanel circleId={selected.id} circleName={selected.name} />
              </Disclosure>
            </div>
          ) : (
            <p className="px-3.5 py-3 text-sm text-silver">Only the circle owner or an admin can invite new people.</p>
          )}
        </MemberList>
      )}

      {me && members.data && (
        <PlacesSection
          key={selected.id}
          circleId={selected.id}
          circleName={selected.name}
          members={members.data}
          myUserId={user.id}
          myRole={selected.myRole}
        />
      )}

      <div data-tour="circle-start">
        <Group title="Circle">
          {canEditCircle(selected.myRole) && (
            <RowButton icon={Pencil} label="Rename circle" onClick={() => setDialog('rename')} />
          )}
          <RowButton icon={Plus} label="New circle" onClick={() => setDialog('create')} />
          <RowButton icon={MailPlus} label="Join with a code" onClick={() => setDialog('join')} />
          <LeaveCircle
            circleId={selected.id}
            circleName={selected.name}
            myRole={selected.myRole}
            memberCount={members.data?.length ?? 1}
          />
        </Group>
      </div>

      <Dialog open={dialog === 'create'} onClose={() => setDialog(null)} title="New circle">
        <CircleNameForm
          submitLabel="Create circle"
          onSubmit={(name) => createCircle.mutateAsync({ name }).then(() => setDialog(null))}
          onCancel={() => setDialog(null)}
        />
      </Dialog>
      <Dialog open={dialog === 'join'} onClose={() => setDialog(null)} title="Join with a code">
        <JoinCodeForm onCode={(code) => navigate(`/invite#${code}`)} />
      </Dialog>
      <Dialog open={dialog === 'rename'} onClose={() => setDialog(null)} title="Rename circle">
        <CircleNameForm
          key={selected.id}
          defaultName={selected.name}
          submitLabel="Save name"
          onSubmit={(name) => renameCircle.mutateAsync({ circleId: selected.id, name }).then(() => setDialog(null))}
          onCancel={() => setDialog(null)}
        />
      </Dialog>
    </div>
  )
}
