import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { Notice } from '@/components/ui/Notice'
import { SkeletonForm } from '@/components/ui/Skeleton'
import { useHasThreadPin, useSetThreadPin } from '@/hooks/useThreadPin'
import { describeError } from '@/services/errors'

const FIELD =
  'mt-1.5 min-h-11 w-full rounded-ctl border border-line-strong bg-abyss px-3 text-white focus:border-cyan focus:outline-none'

function PinField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="block text-sm">
      {label}
      <input
        type="password"
        inputMode="numeric"
        autoComplete="off"
        maxLength={6}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, ''))}
        className={FIELD}
      />
    </label>
  )
}

/** Set, change or remove the PIN that's asked for when a safety thread is late. */
export function ThreadPinSettings() {
  const has = useHasThreadPin()
  const save = useSetThreadPin()
  const [current, setCurrent] = useState('')
  const [password, setPassword] = useState('')
  const [forgot, setForgot] = useState(false)
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)

  if (has.isLoading) return <SkeletonForm label="Loading your PIN settings" className="mt-6" />
  if (has.data === undefined) {
    return (
      <div className="mt-6">
        <Notice tone="error">Couldn’t load your PIN settings. {describeError(has.error)}</Notice>
      </div>
    )
  }

  const proof = !has.data ? {} : forgot ? { password } : { current }
  const run = (value: string | null, message: string) => {
    setProblem(null)
    setDone(null)
    save.reset()
    if (has.data && !(forgot ? password : current)) return setProblem(forgot ? 'Enter your account password.' : 'Enter your current PIN.')
    if (value !== null) {
      if (value.length < 4) return setProblem('Use 4 to 6 numbers.')
      if (value !== again) return setProblem('The two new PINs don’t match.')
    }
    save.mutate(
      { next: value, ...proof },
      {
        onSuccess: () => {
          setDone(message)
          setForgot(false)
          setNext('')
          setAgain('')
        },
        onSettled: () => {
          setCurrent('')
          setPassword('')
        },
      },
    )
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    run(next, has.data ? 'Your PIN is changed.' : 'Your PIN is set.')
  }

  return (
    <form onSubmit={submit} className="mt-4">
      <p className="text-sm text-silver">
        You’ll need this PIN to let go of a safety thread or add more time once it’s late, or any time it has a plate
        number or photo on it. That way someone who takes your phone can’t tell your circle you’re safe.
      </p>
      <div className="mt-5 flex max-w-xs flex-col gap-4">
        {has.data &&
          (forgot ? (
            <label className="block text-sm">
              Account password
              <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className={FIELD} />
            </label>
          ) : (
            <PinField label="Current PIN" value={current} onChange={setCurrent} />
          ))}
        <PinField label="New PIN" value={next} onChange={setNext} />
        <PinField label="New PIN again" value={again} onChange={setAgain} />
      </div>
      {(problem || save.isError) && (
        <div className="mt-4">
          <Notice tone="error">{problem ?? describeError(save.error)}</Notice>
        </div>
      )}
      {done && (
        <div className="mt-4">
          <Notice tone="success">{done}</Notice>
        </div>
      )}
      <div className="mt-5 flex flex-wrap gap-2">
        <Button type="submit" loading={save.isPending}>
          {has.data ? 'Change PIN' : 'Set PIN'}
        </Button>
        {has.data && (
          <Button variant="secondary" disabled={save.isPending} onClick={() => run(null, 'Your PIN is removed.')}>
            Remove PIN
          </Button>
        )}
      </div>
      {has.data && (
        <button type="button" className="mt-3 min-h-11 text-sm text-cyan hover:underline" onClick={() => setForgot(!forgot)}>
          {forgot ? 'Use my current PIN instead' : 'I forgot my PIN'}
        </button>
      )}
    </form>
  )
}
