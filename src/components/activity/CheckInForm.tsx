import { useState, type FormEvent } from 'react'
import { Send } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Notice } from '@/components/ui/Notice'
import { useCheckIn } from '@/hooks/useActivity'
import { describeError } from '@/services/errors'
import { CHECK_IN_NOTE_MAX } from '@/utils/validation'

const QUICK = ['I’m OK', 'On my way', 'Home safe']

export function CheckInForm({ circleId, circleName }: { circleId: string; circleName: string }) {
  const [note, setNote] = useState('')
  const checkIn = useCheckIn(circleId)

  const send = (text: string) => checkIn.mutate(text.trim() || undefined, { onSuccess: () => setNote('') })
  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    send(note)
  }

  return (
    <section aria-labelledby="check-in-heading" className="rounded-panel border border-line bg-deep p-4 sm:p-5">
      <h2 id="check-in-heading" className="font-sans text-base font-semibold">
        Check in with {circleName}
      </h2>
      <p className="mt-1 text-sm text-silver">Let everyone know how you’re doing. This doesn’t send your location.</p>
      <div className="mt-4 flex flex-wrap gap-2">
        {QUICK.map((q) => (
          <Button key={q} variant="secondary" disabled={checkIn.isPending} onClick={() => send(q)}>
            {q}
          </Button>
        ))}
      </div>
      <form onSubmit={onSubmit} className="mt-3 flex gap-2">
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={CHECK_IN_NOTE_MAX}
          aria-label="Your own message (optional)"
          placeholder="Or write your own"
          className="min-h-11 min-w-0 flex-1 rounded-ctl border border-line-strong bg-abyss px-3 text-white placeholder:text-silver/70 focus:border-cyan focus:outline-none"
        />
        <Button type="submit" loading={checkIn.isPending} icon={<Send className="size-4" aria-hidden="true" />}>
          Check in
        </Button>
      </form>
      <div aria-live="polite">
        {checkIn.isError && (
          <div className="mt-3">
            <Notice tone="error">{describeError(checkIn.error)}</Notice>
          </div>
        )}
        {checkIn.isSuccess && <p className="mt-3 text-sm text-cyan">Checked in. {circleName} can see it now.</p>}
      </div>
    </section>
  )
}
