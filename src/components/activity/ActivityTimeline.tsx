import type { ActivityEntry } from '@/types/activity'
import { describeActivity, groupByDay, type ActivityView } from './describeActivity'

const TONE: Record<ActivityView['tone'], string> = {
  default: 'border-line-strong text-silver',
  live: 'border-cyan/60 text-cyan',
  alert: 'border-alert text-alert',
}

/** A thread with a node per event, newest first. */
export function ActivityTimeline({
  entries,
  myUserId,
  now,
}: {
  entries: ActivityEntry[]
  myUserId: string | undefined
  now: Date
}) {
  return (
    <div className="flex flex-col gap-7">
      {groupByDay(entries, now).map((day) => (
        <section key={day.label} aria-label={day.label}>
          <h2 className="font-sans text-sm font-medium text-silver">{day.label}</h2>
          <ol className="mt-3">
            {day.entries.map((e) => {
              const view = describeActivity(e, myUserId)
              const Icon = view.icon
              return (
                <li
                  key={e.id}
                  className="relative flex gap-3 pb-5 before:absolute before:top-8 before:bottom-0 before:left-4 before:w-px before:bg-line-strong last:pb-0 last:before:hidden"
                >
                  <span className={`grid size-8 shrink-0 place-items-center rounded-full border bg-deep ${TONE[view.tone]}`}>
                    <Icon className="size-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1 pt-1">
                    <div className="flex items-baseline justify-between gap-3">
                      <p className={`min-w-0 break-words ${view.tone === 'alert' ? 'font-medium' : ''}`}>{view.text}</p>
                      <time dateTime={e.createdAt} className="shrink-0 text-xs text-silver">
                        {new Date(e.createdAt).toLocaleTimeString(undefined, { timeStyle: 'short' })}
                      </time>
                    </div>
                    {view.note && <p className="mt-0.5 break-words text-sm text-silver">“{view.note}”</p>}
                  </div>
                </li>
              )
            })}
          </ol>
        </section>
      ))}
    </div>
  )
}
