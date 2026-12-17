import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemberSearch } from './MemberSearch'

const navigate = vi.hoisted(() => vi.fn())
vi.mock('react-router', () => ({ useNavigate: () => navigate }))
vi.mock('@/hooks/useCircle', () => ({
  useSelectedCircle: () => ({ selected: { id: 'c1', name: 'Family' } }),
  useCircleMembers: () => ({
    data: [
      { userId: 'andy', displayName: 'Andy', username: 'andy' },
      { userId: 'ana', displayName: 'Ana', username: 'ana' },
    ],
  }),
}))

const type = (value: string) => fireEvent.change(screen.getByRole('combobox'), { target: { value } })
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms))

beforeEach(() => {
  vi.useFakeTimers()
  vi.clearAllMocks()
  render(<MemberSearch />)
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('MemberSearch', () => {
  it('filters once typing pauses', () => {
    type('ana')
    wait(299)
    expect(screen.queryByRole('option')).toBeNull()
    wait(1)
    expect(screen.getAllByRole('option')).toHaveLength(1)
  })

  it('picks from what is typed when Enter beats the delay', () => {
    type('an')
    wait(300)
    type('ana')
    fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Enter' })
    expect(navigate).toHaveBeenCalledWith('/', { state: { focusUserId: 'ana' } })
  })

  it('doesn’t bring back old results after the box is cleared', () => {
    type('ana')
    wait(300)
    type('')
    type('x')
    expect(screen.queryByRole('option')).toBeNull()
  })
})
