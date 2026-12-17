import {
  CircleCheck,
  CircleX,
  Crown,
  Eye,
  Flag,
  MapPinHouse,
  MapPinOff,
  MapPinX,
  MessageCircleCheck,
  Pause,
  Radio,
  Siren,
  Spline,
  Timer,
  UserMinus,
  UserPlus,
  type IconType,
} from '@/components/ui/icons'
import type { ActivityEntry } from '@/types/activity'
import { formatClock } from '@/utils/thread'

export interface ActivityView {
  icon: IconType
  tone: 'default' | 'live' | 'alert'
  text: string
  /** Free text written by the person (a check-in note). */
  note?: string
}

const str = (v: unknown): string | undefined => (typeof v === 'string' && v !== '' ? v : undefined)

/** ", due 9:30 PM", in the reader's own time zone. */
function until(e: ActivityEntry): string {
  const due = new Date(str(e.metadata.due_at) ?? '')
  return Number.isNaN(due.getTime()) ? '' : `, due ${formatClock(due)}`
}

/** Turns a log entry into one sentence, from the reader's point of view. */
export function describeActivity(e: ActivityEntry, myUserId: string | undefined): ActivityView {
  const isMe = e.actorId !== null && e.actorId === myUserId
  const actorName = str(e.metadata.actor_name)
  const who = isMe ? 'You' : (actorName ?? 'Someone')
  const subject = str(e.metadata.display_name) ?? 'a member'

  // Whose SOS: the actor's own, or another member's.
  const sender = str(e.metadata.sender_name)
  const whoseSos = sender && sender !== actorName ? `${sender}’s SOS` : isMe ? 'your SOS' : 'their SOS'

  const threadOwner = e.metadata.user_id === myUserId ? 'you' : subject

  const place = str(e.metadata.place_name) ?? 'a place'

  switch (e.type) {
    case 'circle_created':
      return { icon: Flag, tone: 'default', text: `${who} created the circle` }
    case 'member_joined':
      return { icon: UserPlus, tone: 'default', text: `${who} joined the circle` }
    case 'member_left':
      return e.metadata.account_deleted === true
        ? { icon: UserMinus, tone: 'default', text: 'A member deleted their account' }
        : { icon: UserMinus, tone: 'default', text: `${who} left the circle` }
    case 'member_removed':
      return { icon: UserMinus, tone: 'default', text: `${who} removed ${subject}` }
    case 'owner_changed':
      return { icon: Crown, tone: 'default', text: `${subject} is now the circle owner` }
    case 'member_role_changed': {
      const whom = e.metadata.user_id === myUserId ? 'you' : subject
      const role = e.metadata.role === 'admin' ? 'an admin' : 'a member'
      return { icon: Crown, tone: 'default', text: `${who} made ${whom} ${role}` }
    }
    case 'sharing_enabled':
      return { icon: Radio, tone: 'live', text: `${who} turned on location sharing` }
    case 'sharing_paused':
      return { icon: Pause, tone: 'default', text: `${who} paused location sharing` }
    case 'sharing_stopped':
      return { icon: MapPinOff, tone: 'default', text: `${who} stopped location sharing` }
    case 'check_in':
      return { icon: MessageCircleCheck, tone: 'live', text: `${who} checked in`, note: str(e.metadata.note) }
    case 'thread_tied':
      return { icon: Spline, tone: 'default', text: `${who} tied a thread${until(e)}`, note: str(e.metadata.note) }
    case 'thread_extended':
      return { icon: Timer, tone: 'default', text: `${who} needed more time${until(e)}` }
    case 'thread_checking':
      return { icon: Eye, tone: 'default', text: `${who} went to check on ${threadOwner}` }
    case 'thread_released':
      if (e.metadata.auto === true) {
        const late = e.metadata.late === true ? ', after it snapped' : ''
        return { icon: CircleCheck, tone: 'live', text: `${isMe ? 'Your' : `${who}’s`} thread let go by itself on arrival${late}` }
      }
      return e.metadata.user_id === e.actorId
        ? { icon: CircleCheck, tone: 'live', text: e.metadata.late === true ? `${who} let go of the thread after it snapped` : `${who} arrived and let go of the thread` }
        : { icon: CircleCheck, tone: 'live', text: `${who} checked: ${threadOwner === 'you' ? 'you’re' : `${threadOwner} is`} safe` }
    case 'place_added':
      return { icon: MapPinHouse, tone: 'default', text: `${who} added a place: ${place}` }
    case 'place_removed':
      return { icon: MapPinX, tone: 'default', text: `${who} removed a place: ${place}` }
    case 'place_arrived':
      return { icon: MapPinHouse, tone: 'live', text: `${who} arrived at ${place}` }
    case 'place_left':
      return { icon: MapPinHouse, tone: 'default', text: `${who} left ${place}` }
    case 'sos_created':
      return { icon: Siren, tone: 'alert', text: `${who} sent an SOS` }
    case 'sos_acknowledged':
      return { icon: Eye, tone: 'default', text: `${who} acknowledged ${sender ?? 'a member'}’s SOS` }
    case 'sos_resolved':
      return { icon: CircleCheck, tone: 'default', text: `${who} marked ${whoseSos} as resolved` }
    case 'sos_cancelled':
      return { icon: CircleX, tone: 'default', text: `${who} cancelled ${whoseSos}` }
  }
}

export interface ActivityDay {
  label: string
  entries: ActivityEntry[]
}

/** Groups newest-first entries under Today / Yesterday / date headings. */
export function groupByDay(entries: ActivityEntry[], now: Date): ActivityDay[] {
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  const days: ActivityDay[] = []
  for (const e of entries) {
    const d = new Date(e.createdAt)
    const label =
      d.toDateString() === now.toDateString()
        ? 'Today'
        : d.toDateString() === yesterday.toDateString()
          ? 'Yesterday'
          : d.toLocaleDateString(undefined, {
              weekday: 'short',
              day: 'numeric',
              month: 'long',
              ...(d.getFullYear() !== now.getFullYear() && { year: 'numeric' }),
            })
    const current = days[days.length - 1]
    if (current?.label === label) current.entries.push(e)
    else days.push({ label, entries: [e] })
  }
  return days
}
