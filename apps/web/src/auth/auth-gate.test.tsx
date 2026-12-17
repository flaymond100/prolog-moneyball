import { screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { renderAt } from '@/test/render-app.tsx'

describe('AuthGate', () => {
  afterEach(() => {
    window.location.hash = ''
  })

  it('keeps a rider out of the staff views, whatever the link', async () => {
    renderAt('/squad', { status: 'rider', email: 'rider@example.com', athleteId: 'i900001' })
    expect(await screen.findByRole('heading', { name: 'Calendar', level: 1 })).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Rider' })).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeInTheDocument()
    expect(screen.queryByText('Squad')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sign Out' })).toBeInTheDocument()
  })

  it('tells staff and riders alike how to sign in', async () => {
    renderAt('/squad', { status: 'signed-out' })
    expect(await screen.findByText(/For PROLOG staff and riders/)).toBeInTheDocument()
  })

  it('shows a login with no access what to do', async () => {
    renderAt('/squad', { status: 'no-access', email: 'someone@example.com' })
    expect(await screen.findByText(/has no access yet/)).toBeInTheDocument()
  })

  it('shows Rider Access in Settings to the coach', async () => {
    renderAt('/settings')
    expect(await screen.findByRole('heading', { name: 'Rider Access' })).toBeInTheDocument()
    expect(screen.getByText('Rider access needs the live database.')).toBeInTheDocument()
  })
})
