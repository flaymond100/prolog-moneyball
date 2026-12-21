import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { resetMockCalendarEmails } from '@/data/notification-preferences.ts'
import { renderAt } from '@/test/render-app.tsx'

describe('Settings', () => {
  afterEach(() => {
    resetMockCalendarEmails()
    window.location.hash = ''
  })

  it('lets staff switch calendar emails off', async () => {
    const user = userEvent.setup()
    renderAt('/settings')
    const panel = await screen.findByRole('region', { name: 'Email Notifications' })
    const toggle = within(panel).getByRole('switch', { name: 'Email Me Calendar Changes' })
    await waitFor(() => {
      expect(toggle).toHaveAttribute('aria-checked', 'true')
    })
    await user.click(toggle)
    await waitFor(() => {
      expect(toggle).toHaveAttribute('aria-checked', 'false')
    })
  })
})
