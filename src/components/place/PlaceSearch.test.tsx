import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { PlaceSearch } from './PlaceSearch'

const search = vi.hoisted(() => vi.fn())
vi.mock('@/services/placeSearch', () => ({ searchPlaces: search }))

const sm = { name: 'SM Naga', detail: 'Naga, Bicol Region', latitude: 13.62, longitude: 123.19 }
const onPick = vi.fn()
const onSubmit = vi.fn((e: { preventDefault: () => void }) => e.preventDefault())
const show = () =>
  render(
    <form onSubmit={onSubmit}>
      <PlaceSearch near={null} onPick={onPick} />
      <button type="submit">Save</button>
    </form>,
  )
const box = () => screen.getByRole('searchbox', { name: 'Search for a place' })

beforeEach(() => {
  vi.clearAllMocks()
  search.mockResolvedValue([sm])
})

describe('PlaceSearch', () => {
  it('shows results as you type', async () => {
    show()
    await userEvent.type(box(), 'SM Naga')
    expect(await screen.findByRole('button', { name: /SM Naga/ })).toBeTruthy()
  })

  it('doesn’t search for a single letter', async () => {
    show()
    await userEvent.type(box(), 's')
    await new Promise((r) => setTimeout(r, 400))
    expect(search).not.toHaveBeenCalled()
  })

  it('doesn’t submit the form around it on Enter', async () => {
    show()
    await userEvent.type(box(), 'SM Naga{Enter}')
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('hands over the result that is tapped, and closes the list', async () => {
    show()
    await userEvent.type(box(), 'SM Naga')
    await userEvent.click(await screen.findByRole('button', { name: /SM Naga/ }))
    expect(onPick).toHaveBeenCalledWith(sm)
    expect(screen.queryByRole('list')).toBeNull()
  })

  it('searches once, after typing pauses', async () => {
    show()
    await userEvent.type(box(), 'SM Naga')
    await screen.findByRole('button', { name: /SM Naga/ })
    expect(search).toHaveBeenCalledTimes(1)
    expect(search).toHaveBeenCalledWith('SM Naga', null)
  })

  it('stays closed when a result is tapped before the next search runs', async () => {
    show()
    await userEvent.type(box(), 'SM')
    const result = await screen.findByRole('button', { name: /SM Naga/ })
    await userEvent.type(box(), ' N')
    await userEvent.click(result)
    await new Promise((r) => setTimeout(r, 400))
    expect(screen.queryByRole('list')).toBeNull()
  })

  it('says so when nothing is found', async () => {
    search.mockResolvedValue([])
    show()
    await userEvent.type(box(), 'zzzz{Enter}')
    expect(await screen.findByText(/No places found/)).toBeTruthy()
  })

  it('says so when search is unreachable', async () => {
    search.mockRejectedValue(new Error('offline'))
    show()
    await userEvent.type(box(), 'sm{Enter}')
    expect(await screen.findByText(/Search couldn’t load/)).toBeTruthy()
  })
})
