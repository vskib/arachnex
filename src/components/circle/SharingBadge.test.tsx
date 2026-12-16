import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { SharingBadge } from './SharingBadge'

// Green means a live location, not merely that sharing is switched on.
describe('SharingBadge', () => {
  it('is green when a live location has arrived', () => {
    render(<SharingBadge mode="on" live />)
    expect(screen.getByText('Sharing').className).toContain('text-live')
  })
  it('is not green when sharing is on without a live location', () => {
    render(<SharingBadge mode="on" />)
    expect(screen.getByText('Sharing').outerHTML).not.toMatch(/-live/)
  })
  it.each(['paused', 'off'] as const)('is never green when %s', (mode) => {
    const { container } = render(<SharingBadge mode={mode} live />)
    expect(container.innerHTML).not.toMatch(/-live/)
  })
})
