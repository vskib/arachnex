import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { Button } from './Button'

// Solid red fill is reserved for SOS.
describe('Button variants', () => {
  it('danger is outlined, so it can’t be mistaken for SOS', () => {
    render(<Button variant="danger">Leave circle</Button>)
    const classes = screen.getByRole('button').className.split(' ')
    expect(classes).not.toContain('bg-alert')
    expect(classes).toContain('border-alert/60')
  })
  it('sos is solid red', () => {
    render(<Button variant="sos">Send SOS now</Button>)
    expect(screen.getByRole('button').className.split(' ')).toContain('bg-alert')
  })
})
