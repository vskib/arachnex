import { Zap } from '@/components/ui/icons'
import { presenceLine, type MemberPresence } from '@/utils/presence'

/** "Last seen 40 min ago · 4%": where someone's sharing stands, with their battery if their phone says. */
export function PresenceLine({ presence, now }: { presence: MemberPresence; now: Date }) {
  const pct = presence.location?.batteryPct
  return (
    <>
      {presenceLine(presence, now)}
      {pct != null && (
        <>
          {' · '}
          {presence.location?.charging && (
            <Zap role="img" aria-label="charging" className="mr-0.5 inline size-3 align-[-1px]" />
          )}
          <span className={pct < 20 ? 'font-medium text-alert' : undefined}>{pct}%</span>
        </>
      )}
    </>
  )
}
