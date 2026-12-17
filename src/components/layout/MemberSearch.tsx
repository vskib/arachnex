import { useId, useState } from 'react'
import { useNavigate } from 'react-router'
import { Search } from '@/components/ui/icons'
import { Avatar } from '@/components/ui/Avatar'
import { useCircleMembers, useSelectedCircle } from '@/hooks/useCircle'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { usePopover } from '@/hooks/usePopover'
import type { CircleMember } from '@/types/circle'

/** Finds a member of the current circle and shows them on the tracker. */
export function MemberSearch() {
  const { selected: circle } = useSelectedCircle()
  const { data: members } = useCircleMembers(circle?.id)
  const navigate = useNavigate()
  const { open, setOpen, ref } = usePopover<HTMLDivElement>()
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const listId = useId()
  const typed = query.trim().replace(/^@/, '')
  const settled = useDebouncedValue(typed)

  if (!circle) return <span />

  const find = (text: string) => {
    const t = text.toLowerCase()
    return t ? (members ?? []).filter((m) => m.displayName.toLowerCase().includes(t) || m.username.includes(t)).slice(0, 8) : []
  }
  const q = typed && settled
  const results = find(q)
  const showing = open && q !== ''

  const pick = (m: CircleMember | undefined) => {
    if (!m) return
    setQuery('')
    setOpen(false)
    void navigate('/', { state: { focusUserId: m.userId } })
  }

  return (
    <div ref={ref} className="relative w-full max-w-sm">
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-silver" aria-hidden="true" />
      <input
        type="text"
        role="combobox"
        aria-expanded={showing}
        aria-controls={listId}
        aria-activedescendant={showing && results[active] ? `${listId}-${active}` : undefined}
        aria-label={`Find someone in ${circle.name}`}
        placeholder={`Find someone in ${circle.name}`}
        autoComplete="off"
        value={query}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQuery(e.target.value)
          setActive(0)
          setOpen(true)
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault()
            if (typed !== settled) return
            const step = e.key === 'ArrowDown' ? 1 : -1
            if (results.length > 0) setActive((i) => (i + step + results.length) % results.length)
          } else if (e.key === 'Enter') {
            pick(typed === settled ? results[active] : find(typed)[0])
          }
        }}
        className="h-10 w-full rounded-ctl border border-line-strong bg-abyss pr-3 pl-9 text-sm text-white placeholder:text-silver/80 focus:border-cyan focus:outline-none"
      />
      {showing && (
        <ul
          id={listId}
          role="listbox"
          aria-label="Matching members"
          className="absolute inset-x-0 top-11 z-50 overflow-hidden rounded-panel border border-line-strong bg-deep shadow-xl"
        >
          {results.length === 0 && (
            <li role="presentation" className="px-3 py-2.5 text-sm text-silver">
              No one here matches “{q}”.
            </li>
          )}
          {results.map((m, i) => (
            <li
              key={m.userId}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onPointerEnter={() => setActive(i)}
              onClick={() => pick(m)}
              className={`flex cursor-pointer items-center gap-3 px-3 py-2.5 ${i === active ? 'bg-panel' : ''}`}
            >
              <Avatar name={m.displayName} url={m.avatarUrl} frame={m.avatarFrame} size={28} />
              <span className="min-w-0 text-sm">
                <span className="block truncate">{m.displayName}</span>
                <span className="block truncate text-xs text-silver">@{m.username}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
