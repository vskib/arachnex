import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { ThreadDemo } from './ThreadDemo'

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      callback: (entries: { isIntersecting: boolean }[]) => void
      constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
        this.callback = callback
      }
      observe() {
        this.callback([{ isIntersecting: true }])
      }
      disconnect() {}
    },
  )
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  delete document.documentElement.dataset.motion
})

describe('ThreadDemo', () => {
  it('snaps when the time runs out, and can be played again', () => {
    render(<ThreadDemo />)
    act(() => vi.advanceTimersByTime(7100))
    expect(screen.getByText('Your circle is told to check on you')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Play again' }))
    expect(screen.getByRole('button', { name: 'Let go' })).toBeInTheDocument()
  })

  it('doesn’t snap once you let go', () => {
    render(<ThreadDemo />)
    fireEvent.click(screen.getByRole('button', { name: 'Let go' }))
    act(() => vi.advanceTimersByTime(10_000))
    expect(screen.getByText('You’re home')).toBeInTheDocument()
    expect(screen.queryByText('Your circle is told to check on you')).not.toBeInTheDocument()
  })

  it('is a still picture when motion is reduced', () => {
    document.documentElement.dataset.motion = 'reduce'
    render(<ThreadDemo />)
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})
