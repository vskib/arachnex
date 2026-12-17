import { SkeletonRows } from '@/components/ui/Skeleton'
import { useState, type FormEvent } from 'react'
import { Megaphone, Plus, Star, X } from '@/components/ui/icons'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Notice } from '@/components/ui/Notice'
import {
  useAppFeedback,
  useDeleteAnnouncement,
  useIsDeveloper,
  useSendAnnouncement,
  useSentAnnouncements,
  useSetAnnouncementPin,
} from '@/hooks/useAnnouncements'
import {
  ANNOUNCEMENT_LINKS_MAX,
  ANNOUNCEMENT_MESSAGE_MAX,
  ANNOUNCEMENT_TITLE_MAX,
  safeLink,
} from '@/services/announcements'
import { describeError } from '@/services/errors'

const FIELD =
  'mt-1.5 w-full rounded-ctl border border-line-strong bg-abyss px-3 text-white placeholder:text-silver/70 focus:border-cyan focus:outline-none'

const when = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })

/**
 * Only for the ARACHNEX developer: tell every user something, and read what
 * they wrote with their ratings. The server checks every action again.
 */
export function DeveloperSection() {
  const isDeveloper = useIsDeveloper().data === true
  if (!isDeveloper) return null
  return (
    <section className="border-b border-line py-8" aria-labelledby="developer">
      <h2 id="developer" className="text-xl">
        Developer
      </h2>
      <p className="mt-1 text-sm text-silver">Only you see this section.</p>
      <Compose />
      <Sent />
      <Feedback />
    </section>
  )
}

function Compose() {
  const send = useSendAnnouncement()
  const [title, setTitle] = useState('')
  const [message, setMessage] = useState('')
  const [links, setLinks] = useState<string[]>([])
  const [confirming, setConfirming] = useState(false)
  const [sent, setSent] = useState(false)
  const linkOk = links.every((l) => l.trim() === '' || safeLink(l.trim()) !== null)
  const ready = title.trim() !== '' && message.trim() !== '' && linkOk

  const ask = (e: FormEvent) => {
    e.preventDefault()
    setSent(false)
    if (ready) setConfirming(true)
  }

  const confirm = () => {
    send.mutate(
      { title, message, links: links.map((l) => l.trim()).filter(Boolean) },
      {
        onSuccess: () => {
          setTitle('')
          setMessage('')
          setLinks([])
          setSent(true)
        },
        onSettled: () => setConfirming(false),
      },
    )
  }

  return (
    <form onSubmit={ask} className="mt-5">
      <h3 className="font-sans text-base font-semibold">New announcement</h3>
      <label className="mt-3 block text-sm">
        Title
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={ANNOUNCEMENT_TITLE_MAX}
          placeholder="New ARACHNEX update"
          className={`min-h-11 ${FIELD}`}
        />
      </label>
      <label className="mt-3 block text-sm">
        Message
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          maxLength={ANNOUNCEMENT_MESSAGE_MAX}
          rows={4}
          placeholder="Version 1.5 is out. Download the new APK."
          className={`py-2 ${FIELD}`}
        />
      </label>
      <p className="mt-1 text-xs text-silver">{`${message.length}/${ANNOUNCEMENT_MESSAGE_MAX}`}</p>
      {links.map((link, i) => {
        const label = i === 0 ? 'Link' : `Link ${i + 1}`
        return (
          <div key={i} className="mt-3 flex items-end gap-2">
            <label className="block min-w-0 flex-1 text-sm">
              {label}
              <input
                type="url"
                inputMode="url"
                autoFocus
                value={link}
                onChange={(e) => setLinks(links.map((l, j) => (j === i ? e.target.value : l)))}
                placeholder="https://"
                className={`min-h-11 ${FIELD}`}
              />
            </label>
            <button
              type="button"
              aria-label={`Remove ${label.toLowerCase()}`}
              onClick={() => setLinks(links.filter((_, j) => j !== i))}
              className="grid size-11 shrink-0 place-items-center rounded-ctl border border-line text-silver hover:border-cyan hover:text-white"
            >
              <X className="size-5" aria-hidden="true" />
            </button>
          </div>
        )
      })}
      {links.length < ANNOUNCEMENT_LINKS_MAX && (
        <button
          type="button"
          onClick={() => setLinks([...links, ''])}
          className="mt-2 flex min-h-11 items-center gap-2 text-sm text-cyan hover:underline"
        >
          <Plus className="size-5" aria-hidden="true" />
          {links.length === 0 ? 'Add link' : 'Add another link'}
        </button>
      )}
      {!linkOk && <p className="mt-1 text-xs text-alert">The link must start with https://</p>}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={!ready || send.isPending}>
          <Megaphone className="size-4" aria-hidden="true" />
          Send to everyone
        </Button>
        {sent && (
          <p className="text-sm text-cyan" role="status">
            Sent to everyone.
          </p>
        )}
      </div>
      {send.isError && !confirming && (
        <div className="mt-3">
          <Notice tone="error">Not sent. {describeError(send.error)}</Notice>
        </div>
      )}
      <Dialog open={confirming} onClose={() => setConfirming(false)} title="Send this announcement?">
        <p className="text-silver">This notifies every ARACHNEX user.</p>
        <p className="mt-3 font-medium break-words">{title.trim()}</p>
        <p className="mt-1 max-h-[35dvh] overflow-y-auto text-sm break-words whitespace-pre-line text-silver">{message.trim()}</p>
        <div className="mt-5 flex gap-2">
          <Button onClick={confirm} loading={send.isPending}>
            Send
          </Button>
          <Button variant="ghost" onClick={() => setConfirming(false)} disabled={send.isPending}>
            Cancel
          </Button>
        </div>
      </Dialog>
    </form>
  )
}

function Sent() {
  const sent = useSentAnnouncements(true)
  const remove = useDeleteAnnouncement()
  const pin = useSetAnnouncementPin()
  return (
    <div className="mt-8">
      <h3 className="font-sans text-base font-semibold">Sent</h3>
      <p className="mt-1 text-xs text-silver">
        You can pin one. It stays at the top of everyone’s ARACHNEX tab until you unpin it.
      </p>
      {pin.isError && (
        <div className="mt-2">
          <Notice tone="error">Not changed. {describeError(pin.error)}</Notice>
        </div>
      )}
      {sent.isError && (
        <div className="mt-2">
          <Notice tone="error">Couldn’t load them. {describeError(sent.error)}</Notice>
        </div>
      )}
      {sent.isLoading && <SkeletonRows label="Loading sent announcements" rows={2} className="mt-3" />}
      {sent.data?.length === 0 && <p className="mt-2 text-sm text-silver">Nothing sent yet.</p>}
      {remove.isError && (
        <div className="mt-2">
          <Notice tone="error">Not deleted. {describeError(remove.error)}</Notice>
        </div>
      )}
      <ul className="mt-2 divide-y divide-line">
        {sent.data?.map((a) => (
          <li key={a.id} className="flex items-start gap-3 py-3">
            <div className="min-w-0 flex-1 text-sm">
              <p className="font-medium break-words">{a.title}</p>
              <p className="break-words whitespace-pre-line text-silver">{a.message}</p>
              <p className="mt-1 text-xs text-silver">
                {a.pinned_at && <span className="font-medium text-cyan">Pinned · </span>}
                {when(a.created_at)}
              </p>
            </div>
            <Button
              variant="ghost"
              disabled={pin.isPending}
              onClick={() => pin.mutate({ id: a.id, pinned: !a.pinned_at })}
            >
              {a.pinned_at ? 'Unpin' : 'Pin'}
            </Button>
            <Button
              variant="ghost"
              className="text-alert"
              disabled={remove.isPending}
              onClick={() => remove.mutate(a.id)}
            >
              Delete
            </Button>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Feedback() {
  const feedback = useAppFeedback(true)
  return (
    <div className="mt-8">
      <h3 className="font-sans text-base font-semibold">Feedback</h3>
      {feedback.isError && (
        <div className="mt-2">
          <Notice tone="error">Couldn’t load feedback. {describeError(feedback.error)}</Notice>
        </div>
      )}
      {feedback.isLoading && <SkeletonRows label="Loading feedback" rows={2} className="mt-3" />}
      {feedback.data?.length === 0 && <p className="mt-2 text-sm text-silver">No feedback yet.</p>}
      <ul className="mt-2 divide-y divide-line">
        {feedback.data?.map((f) => (
          <li key={`${f.username}-${f.updated_at}`} className="py-3 text-sm">
            <p className="flex items-center gap-2">
              <span className="font-medium">{f.username}</span>
              <span className="inline-flex items-center gap-1 text-silver">
                <Star className="size-3.5" fill="currentColor" aria-hidden="true" />
                {`${f.rating}/5`}
              </span>
              <span className="text-xs text-silver">{when(f.updated_at)}</span>
            </p>
            <p className="mt-1 break-words whitespace-pre-line text-silver">{f.feedback}</p>
          </li>
        ))}
      </ul>
    </div>
  )
}
