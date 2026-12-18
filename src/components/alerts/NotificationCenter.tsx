import { SkeletonRows } from '@/components/ui/Skeleton'
import { useState } from 'react'
import { Link } from 'react-router'
import { Bell, Megaphone, RefreshCw } from '@/components/ui/icons'
import { describeActivity } from '@/components/activity/describeActivity'
import { useAuth } from '@/hooks/useAuth'
import { useNotifications, useSaveNotificationSettings } from '@/hooks/useActivity'
import { useMyCircles } from '@/hooks/useCircle'
import { useNow } from '@/hooks/useLocation'
import { usePopover } from '@/hooks/usePopover'
import { describeError } from '@/services/errors'
import { useAppUpdate } from '@/components/app/AppUpdateProvider'
import { usePinnedAnnouncement } from '@/hooks/useAnnouncements'
import { linkLabel } from '@/services/announcements'
import { useCircleStore } from '@/stores/circleStore'
import { formatRelativeTime } from '@/utils/formatting'

type Tab = 'circles' | 'developer'
const TABS: { id: Tab; label: string }[] = [
  { id: 'circles', label: 'Circles' },
  { id: 'developer', label: 'ARACHNEX' },
]

/**
 * Bell with an unread count. Circle activity and messages from the developer
 * have a tab each; looking at a tab marks only that tab as seen.
 */
export function NotificationCenter() {
  const { user } = useAuth()
  const { items, isUnread, unread, isError, error, isLoading } = useNotifications()
  const { data: circles } = useMyCircles()
  const save = useSaveNotificationSettings()
  const selectCircle = useCircleStore((s) => s.selectCircle)
  const { open, setOpen, ref } = usePopover<HTMLDivElement>()
  const now = useNow(30_000)
  // Keep the "new" dots visible while the panel that cleared them is open.
  const [newIds, setNewIds] = useState<Set<string>>(new Set())
  const {
    nativeUpdate,
    developerAnnouncement: announcement,
    announcementUnread,
    markAnnouncementRead,
  } = useAppUpdate()

  const pinned = usePinnedAnnouncement().data ?? null
  const [tab, setTab] = useState<Tab>('circles')

  const show = (next: Tab) => {
    setTab(next)
    if (next === 'developer') {
      if (announcementUnread) markAnnouncementRead()
    } else if (unread > 0 && items[0]) {
      setNewIds(new Set(items.filter((i) => isUnread(i.createdAt)).map((i) => i.id)))
      // Use the server's own time, so a wrong device clock can't hide anything.
      save.mutate({ seenAt: items[0].createdAt })
    }
  }

  const toggle = () => {
    if (!open) {
      setNewIds(new Set())
      show(unread === 0 && announcementUnread ? 'developer' : 'circles')
    }
    setOpen(!open)
  }

  const counts: Record<Tab, number> = {
    circles: unread,
    developer: (announcementUnread ? 1 : 0) + (nativeUpdate ? 1 : 0),
  }
  const totalUnread = counts.circles + counts.developer
  const messages = [
    ...(pinned ? [{ ...pinned, pinned: true }] : []),
    ...(announcement && announcement.id !== pinned?.id ? [{ ...announcement, pinned: false }] : []),
  ]

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-label={totalUnread > 0 ? `Notifications, ${totalUnread} new` : 'Notifications'}
        className="relative grid size-11 place-items-center rounded-ctl text-silver hover:bg-panel hover:text-white"
      >
        <Bell className="size-5" aria-hidden="true" />
        {totalUnread > 0 && (
          <span className="absolute top-1 right-1 min-w-4.5 rounded-full bg-cyan px-1 text-center text-[0.6875rem] leading-4.5 font-semibold text-abyss">
            {totalUnread > 9 ? '9+' : totalUnread}
          </span>
        )}
      </button>

      {open && (
        <section
          aria-label="Notifications"
          className="fixed inset-x-3 top-[calc(max(env(safe-area-inset-top),var(--native-safe-top,0px))+3.5rem)] z-50 flex max-h-[min(60dvh,26rem)] flex-col rounded-panel border border-line-strong bg-deep shadow-xl md:absolute md:inset-x-auto md:top-12 md:right-0 md:w-96"
        >
          <div className="flex items-center justify-between border-b border-line px-3 py-2">
            <h2 className="font-sans text-base font-semibold">Notifications</h2>
            <Link to="/profile/notifications" onClick={() => setOpen(false)} className="text-sm text-cyan hover:underline">
              Settings
            </Link>
          </div>
          <div role="tablist" aria-label="Kind of notification" className="flex gap-1 border-b border-line p-1.5">
            {TABS.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                onClick={() => show(id)}
                className={`flex min-h-9 flex-1 items-center justify-center gap-2 rounded-ctl text-sm font-medium ${
                  tab === id ? 'bg-panel text-white' : 'text-silver hover:text-white'
                }`}
              >
                {label}
                {counts[id] > 0 && (
                  <span className="min-w-4.5 rounded-full bg-cyan px-1 text-center text-[0.6875rem] leading-4.5 font-semibold text-abyss">
                    {counts[id] > 9 ? '9+' : counts[id]}
                  </span>
                )}
              </button>
            ))}
          </div>
          <div role="tabpanel" className="overflow-y-auto">
            {tab === 'circles' && (
              <>
                {isLoading && <SkeletonRows label="Loading notifications" className="p-4" />}
                {isError && <p className="p-4 text-sm text-silver">Couldn’t load notifications. {describeError(error)}</p>}
                {!isLoading && !isError && items.length === 0 && (
                  <p className="p-4 text-sm text-silver">Nothing from your circles in the last 7 days.</p>
                )}
              </>
            )}
            {tab === 'developer' && messages.length === 0 && !nativeUpdate && (
              <p className="p-4 text-sm text-silver">Nothing from ARACHNEX right now.</p>
            )}
            <ul className="divide-y divide-line">
              {tab === 'developer' && messages.map((m) => (
                <li key={m.id} className={m.pinned ? 'bg-panel/60' : ''}>
                  <AnnouncementItem
                    title={m.title}
                    message={m.message}
                    links={m.links}
                    pinned={m.pinned}
                    unread={announcementUnread && m.id === announcement?.id}
                    onOpen={() => setOpen(false)}
                  />
                </li>
              ))}
              {tab === 'developer' && nativeUpdate && (
                <li className="flex gap-2.5 px-3 py-2">
                  <RefreshCw className="mt-0.5 size-4 shrink-0 text-cyan" aria-hidden="true" />
                  <div className="min-w-0 flex-1 text-sm">
                    <p className="font-medium">ARACHNEX {nativeUpdate.version} is available</p>
                    <p className="text-silver">A new update is ready.</p>
                    {nativeUpdate.notes ? (
                      <SeeMore text={nativeUpdate.notes} hidden />
                    ) : null}
                    <a
                      href={nativeUpdate.downloadUrl}
                      onClick={() => setOpen(false)}
                      className="flex min-h-8 items-center text-cyan hover:underline"
                    >
                      Download update
                    </a>
                  </div>
                  <span className="mt-1.5 size-2 shrink-0 rounded-full bg-cyan">
                    <span className="sr-only">New</span>
                  </span>
                </li>
              )}
              {tab === 'circles' && items.map((e) => {
                const view = describeActivity(e, user?.id)
                const Icon = view.icon
                return (
                  <li key={e.id}>
                    <Link
                      to={e.type.startsWith('sos_') ? '/sos' : e.type.startsWith('place_') ? '/circle' : '/activity'}
                      onClick={() => {
                        selectCircle(e.circleId)
                        setOpen(false)
                      }}
                      className="flex gap-2.5 px-3 py-2 hover:bg-panel/60"
                    >
                      <Icon
                        className={`mt-0.5 size-4 shrink-0 ${view.tone === 'alert' ? 'text-alert' : 'text-cyan'}`}
                        aria-hidden="true"
                      />
                      <span className="min-w-0 flex-1 text-sm">
                        <span className="block break-words">{view.text}</span>
                        {view.note && <span className="block break-words text-silver">“{view.note}”</span>}
                        <span className="block text-xs text-silver">
                          {circles?.find((c) => c.id === e.circleId)?.name ?? 'Circle'} ·{' '}
                          {formatRelativeTime(e.createdAt, now)}
                        </span>
                      </span>
                      {newIds.has(e.id) && (
                        <span className="mt-1.5 size-2 shrink-0 rounded-full bg-cyan">
                          <span className="sr-only">New</span>
                        </span>
                      )}
                    </Link>
                  </li>
                )
              })}
            </ul>
          </div>
        </section>
      )}
    </div>
  )
}

interface AnnouncementItemProps {
  title: string
  message: string
  /** Opened in the browser; https only. */
  links: string[]
  pinned: boolean
  unread: boolean
  onOpen: () => void
}

/** A message from the ARACHNEX developer to everyone. */
function AnnouncementItem({ title, message, links, pinned, unread, onOpen }: AnnouncementItemProps) {
  return (
    <div className="flex gap-2.5 px-3 py-2">
      <Megaphone className="mt-0.5 size-4 shrink-0 text-cyan" aria-hidden="true" />
      <div className="min-w-0 flex-1 text-sm">
        {pinned && <p className="text-xs font-medium text-cyan">Pinned</p>}
        <p className="font-medium break-words">{title}</p>
        <SeeMore text={message} />
        {links.map((link, i) => (
          <a
            key={i}
            href={link}
            target="_blank"
            rel="noreferrer"
            onClick={onOpen}
            className="flex min-h-8 items-center text-cyan hover:underline"
          >
            Open {linkLabel(link)}
          </a>
        ))}
      </div>
      {unread && (
        <span className="mt-1.5 size-2 shrink-0 rounded-full bg-cyan">
          <span className="sr-only">New</span>
        </span>
      )}
    </div>
  )
}

/** Long text behind "See more". With `hidden`, none of it shows until tapped. */
function SeeMore({ text, hidden = false }: { text: string; hidden?: boolean }) {
  const [open, setOpen] = useState(false)
  const long = hidden || text.length > 140 || text.split('\n').length > 3
  return (
    <>
      {(open || !hidden) && (
        <p className={`break-words whitespace-pre-line text-silver ${long && !open ? 'line-clamp-3' : ''}`}>{text}</p>
      )}
      {long && (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="flex min-h-8 items-center text-cyan hover:underline"
        >
          {open ? 'See less' : 'See more'}
        </button>
      )}
    </>
  )
}
