import { Link } from 'react-router'
import { ArrowLeft, Crosshair, Navigation } from '@/components/ui/icons'
import { Avatar } from '@/components/ui/Avatar'
import { PresenceLine } from './PresenceLine'
import type { MemberPresence } from '@/utils/presence'
import { formatAccuracy, formatCoordinates } from '@/utils/formatting'

const DOT: Record<MemberPresence['freshness'], string> = {
  live: 'bg-live',
  stale: 'bg-silver/70',
  none: 'border border-silver/50',
}

interface MemberPanelProps {
  presences: MemberPresence[]
  selected: MemberPresence | null
  onSelect: (userId: string | null) => void
  onShowOnMap: (p: MemberPresence) => void
  now: Date
  realtime: string
}

export function MemberPanel({ presences, selected, onSelect, onShowOnMap, now, realtime }: MemberPanelProps) {
  if (selected) return <MemberDetails p={selected} onBack={() => onSelect(null)} onShowOnMap={onShowOnMap} now={now} />

  const live = presences.filter((p) => p.freshness === 'live').length
  return (
    <div>
      <div className="flex items-baseline justify-between px-4 pt-4 pb-2">
        <h2 className="font-sans text-base font-semibold">Members</h2>
        <span className="text-xs text-silver">
          {live} of {presences.length} live
        </span>
      </div>
      <ul className="divide-y divide-line">
        {presences.map((p) => (
          <li key={p.member.userId}>
            <button
              type="button"
              onClick={() => {
                onSelect(p.member.userId)
                if (p.location) onShowOnMap(p)
              }}
              className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-panel/60"
            >
              <span className="relative">
                <Avatar name={p.member.displayName} url={p.member.avatarUrl} frame={p.member.avatarFrame} size={38} />
                <span
                  className={`absolute -right-0.5 -bottom-0.5 size-3 rounded-full ring-2 ring-deep ${DOT[p.freshness]}`}
                  aria-hidden="true"
                />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm text-white">
                  {p.member.displayName}
                  {p.isMe && <span className="text-silver"> (you)</span>}
                </span>
                <span className={`block truncate text-xs ${p.freshness === 'live' ? 'text-live' : 'text-silver'}`}>
                  {p.sos && <strong className="font-medium text-alert">SOS active · </strong>}
                  <PresenceLine presence={p} now={now} />
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p className="px-4 py-3 text-xs text-silver/80">
        {realtime === 'live'
          ? 'Live updates connected.'
          : realtime === 'reconnecting'
            ? 'Reconnecting to live updates… Locations refresh every minute meanwhile.'
            : 'Connecting to live updates…'}
      </p>
    </div>
  )
}

function MemberDetails({
  p,
  onBack,
  onShowOnMap,
  now,
}: {
  p: MemberPresence
  onBack: () => void
  onShowOnMap: (p: MemberPresence) => void
  now: Date
}) {
  const l = p.location
  return (
    <div className="p-4">
      <button
        type="button"
        onClick={onBack}
        className="-ml-1 inline-flex min-h-9 items-center gap-1.5 rounded-ctl px-1 text-sm text-silver hover:text-white"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        All members
      </button>
      <div className="mt-3 flex items-center gap-3">
        <Avatar name={p.member.displayName} url={p.member.avatarUrl} frame={p.member.avatarFrame} size={48} />
        <div className="min-w-0">
          <h2 className="truncate text-xl">
            {p.member.displayName}
            {p.isMe && <span className="font-sans text-base font-normal text-silver"> (you)</span>}
          </h2>
          {p.member.username && <p className="text-sm text-silver">@{p.member.username}</p>}
          {p.isMe && (
            <Link to="/profile/me#border" className="inline-flex min-h-8 items-center text-sm text-cyan hover:underline">
              Change your border
            </Link>
          )}
        </div>
      </div>

      {p.sos && (
        <Link
          to="/sos"
          className="mt-4 flex min-h-11 items-center justify-between gap-3 rounded-ctl border border-alert/60 px-3 text-sm hover:bg-panel"
        >
          SOS active
          <span className="text-cyan">Open alert</span>
        </Link>
      )}

      <p className={`mt-4 text-sm ${p.freshness === 'live' ? 'text-live' : 'text-silver'}`}>
        <PresenceLine presence={p} now={now} />
      </p>

      {l && (
        <dl className="mt-3 divide-y divide-line border-y border-line text-sm">
          <Row label="Last update" value={new Date(l.receivedAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })} />
          <Row label="Accuracy" value={formatAccuracy(l.accuracyM)} />
          {l.speedMps != null && l.speedMps > 0.5 && <Row label="Speed" value={`${Math.round(l.speedMps * 3.6)} km/h`} />}
          <Row label="Coordinates" value={formatCoordinates(l.latitude, l.longitude, 5)} />
        </dl>
      )}

      {l && (
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onShowOnMap(p)}
            className="inline-flex min-h-10 items-center gap-2 rounded-ctl border border-line-strong px-3 text-sm hover:border-cyan"
          >
            <Crosshair className="size-4" aria-hidden="true" />
            Show on map
          </button>
          {!p.isMe && (
            <a
              href={`https://www.openstreetmap.org/directions?to=${l.latitude.toFixed(6)}%2C${l.longitude.toFixed(6)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-10 items-center gap-2 rounded-ctl border border-line-strong px-3 text-sm hover:border-cyan"
            >
              <Navigation className="size-4" aria-hidden="true" />
              Directions
            </a>
          )}
        </div>
      )}
      {!l && (
        <p className="mt-3 text-sm text-silver">
          {p.member.sharing === 'on'
            ? 'They’re sharing, but no location has arrived in the last 24 hours.'
            : 'Their location isn’t shared with this circle.'}
        </p>
      )}
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3 py-2">
      <dt className="text-silver">{label}</dt>
      <dd className="text-right text-white">{value}</dd>
    </div>
  )
}
