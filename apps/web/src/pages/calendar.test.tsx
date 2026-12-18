import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AuthState } from '@/auth/auth-context.ts'
import { resetMockCalendar } from '@/data/calendar.ts'
import { renderAt } from '@/test/render-app.tsx'

const VIEWER: AuthState = { status: 'staff', email: null, role: 'viewer', mock: true }

describe('Calendar', () => {
  afterEach(() => {
    resetMockCalendar()
    sessionStorage.clear()
    window.location.hash = ''
    vi.restoreAllMocks()
  })

  it('lists upcoming events by month, soonest first', async () => {
    renderAt('/calendar')
    const titles = await screen.findAllByRole('link', { name: /\(Mock\)/ })
    const names = titles.map((t) => t.textContent)
    expect(names[0]).toContain('Season Kick-Off (Mock)')
    expect(names.join(' ')).toContain('Winter Camp (Mock)')
    expect(names.join(' ')).not.toContain('Autumn Classic (Mock)')
  })

  it('filters by kind and shows past events on request', async () => {
    const user = userEvent.setup()
    renderAt('/calendar')
    await screen.findByText('Winter Camp (Mock)')

    await user.selectOptions(screen.getByLabelText('Kind'), 'meeting')
    expect(screen.getByText('Season Kick-Off (Mock)')).toBeInTheDocument()
    expect(screen.queryByText('Winter Camp (Mock)')).not.toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('Kind'), 'all')
    await user.click(screen.getByRole('button', { name: 'Past' }))
    expect(screen.getByText('Autumn Classic (Mock)')).toBeInTheDocument()
    expect(screen.queryByText('Winter Camp (Mock)')).not.toBeInTheDocument()
  })

  it('highlights mandatory events and filters athlete events', async () => {
    const user = userEvent.setup()
    renderAt('/calendar')
    const race = await screen.findByRole('link', { name: /Leipzig Kriterium \(Mock\)/ })
    expect(within(race).getByText('Mandatory')).toBeInTheDocument()
    const gravel = screen.getByRole('link', { name: /Gravel Weekend \(Mock\)/ })
    expect(within(gravel).getByText('Athlete Event')).toBeInTheDocument()
    expect(await within(gravel).findByText(/Proposed by/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /^Athlete Events/ }))
    expect(screen.getByText('Gravel Weekend (Mock)')).toBeInTheDocument()
    expect(screen.queryByText('Leipzig Kriterium (Mock)')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /^Team Events/ }))
    expect(screen.getByText('Leipzig Kriterium (Mock)')).toBeInTheDocument()
    expect(screen.queryByText('Gravel Weekend (Mock)')).not.toBeInTheDocument()
  })

  it('counts each quick view, keeps the filters and offers a reset when empty', async () => {
    const user = userEvent.setup()
    const { unmount } = renderAt('/calendar')
    await screen.findByText('Winter Camp (Mock)')
    // Upcoming mock events: kick-off, camp, gravel weekend (athlete), kriterium (mandatory).
    expect(screen.getByRole('button', { name: 'All 4' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Mandatory 1' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Going/ })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Mandatory 1' }))
    expect(screen.getByText('Leipzig Kriterium (Mock)')).toBeInTheDocument()
    expect(screen.queryByText('Winter Camp (Mock)')).not.toBeInTheDocument()
    unmount()

    // Coming back keeps the view.
    renderAt('/calendar')
    expect(await screen.findByRole('button', { name: 'Mandatory 1' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await user.click(screen.getByRole('button', { name: 'Past' }))
    expect(screen.getByText(/Nothing here in the past/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Show All' }))
    expect(screen.getByText('Autumn Classic (Mock)')).toBeInTheDocument()
  })

  it('lets the coach make an athlete event a team event', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    renderAt('/calendar/mock-athlete')
    await user.click(await screen.findByRole('button', { name: 'Make Team Event' }))
    await waitFor(() => {
      expect(screen.queryByText('Athlete Event')).not.toBeInTheDocument()
    })
    expect(screen.queryByRole('button', { name: 'Make Team Event' })).not.toBeInTheDocument()
  })

  it('offers New Event to the coach only', async () => {
    const { unmount } = renderAt('/calendar')
    expect(await screen.findByRole('link', { name: 'New Event' })).toBeInTheDocument()
    unmount()

    renderAt('/calendar', VIEWER)
    await screen.findByText('Winter Camp (Mock)')
    expect(screen.queryByRole('link', { name: 'New Event' })).not.toBeInTheDocument()
  })

  it('shows an event with its description, logistics links and who is going', async () => {
    renderAt('/calendar/mock-camp', VIEWER)
    expect(await screen.findByRole('heading', { name: 'Winter Camp (Mock)' })).toBeInTheDocument()
    expect(screen.getByText(/Base block before the season/)).toBeInTheDocument()

    const logistics = screen.getByRole('region', { name: 'Logistics' })
    const link = within(logistics).getByRole('link', { name: 'https://example.com/hotel' })
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    expect(within(logistics).getByText('Arrival and Departure')).toBeInTheDocument()

    const going = await screen.findByRole('region', { name: "Who's Going (2)" })
    expect(within(going).getByText('1 free seat in my car to the airport')).toBeInTheDocument()
    // No avatar yet: initials stand in.
    expect(within(going).getAllByText(/^[A-Z]{1,2}$/)).toHaveLength(2)
    expect(screen.queryByRole('link', { name: 'Edit Event' })).not.toBeInTheDocument()
    expect(within(going).queryByRole('button', { name: /Remove/ })).not.toBeInTheDocument()
  })

  it('lets the coach add and remove riders', async () => {
    const user = userEvent.setup()
    renderAt('/calendar/mock-race')
    const going = await screen.findByRole('region', { name: "Who's Going (0)" })

    const select = within(going).getByLabelText('Rider to add')
    const option = within(select).getAllByRole('option')[1]
    if (!option) throw new Error('no rider to add')
    await user.selectOptions(select, option)
    await user.click(within(going).getByRole('button', { name: 'Add Rider' }))
    const after = await screen.findByRole('region', { name: "Who's Going (1)" })

    await user.click(within(after).getByRole('button', { name: /^Remove / }))
    expect(await screen.findByRole('region', { name: "Who's Going (0)" })).toBeInTheDocument()
  })

  it('explains form mistakes, then creates the event and opens it', async () => {
    const user = userEvent.setup()
    renderAt('/calendar/new')
    await screen.findByRole('heading', { name: 'New Event' })

    await user.click(screen.getByRole('button', { name: 'Create Event' }))
    expect(await screen.findByText('Give the event a title.')).toBeInTheDocument()
    expect(screen.getByLabelText('Title')).toHaveAttribute('aria-invalid', 'true')

    await user.type(screen.getByLabelText('Title'), 'Spring Classic')
    await user.type(screen.getByLabelText('Start Date'), '2027-04-12')
    await user.type(screen.getByLabelText('End Date'), '2027-04-11')
    await user.click(screen.getByRole('button', { name: 'Create Event' }))
    expect(
      await screen.findByText('The end date cannot be before the start date.'),
    ).toBeInTheDocument()

    await user.clear(screen.getByLabelText('End Date'))
    await user.type(screen.getByLabelText('End Date'), '2027-04-12')
    await user.type(screen.getByLabelText('Hotel'), 'Hotel Am Ring')
    await user.click(screen.getByRole('button', { name: 'Create Event' }))

    const panel = await screen.findByRole('dialog', { name: 'Spring Classic' })
    expect(within(panel).getByRole('heading', { name: 'Spring Classic' })).toBeInTheDocument()
    expect(within(panel).getByText('12 April 2027')).toBeInTheDocument()
    expect(within(panel).getByText('Hotel Am Ring')).toBeInTheDocument()
  })

  it('opens an event in a panel over the calendar and closes it again', async () => {
    const user = userEvent.setup()
    const { router } = renderAt('/calendar')
    await user.click(await screen.findByRole('link', { name: /Winter Camp \(Mock\)/ }))
    const panel = await screen.findByRole('dialog', { name: 'Winter Camp (Mock)' })
    expect(within(panel).getByRole('heading', { name: 'Winter Camp (Mock)' })).toBeVisible()
    expect(within(panel).queryByRole('link', { name: 'Calendar' })).not.toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/calendar/mock-camp')

    await user.click(within(panel).getByRole('button', { name: 'Close' }))
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/calendar')
    })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Calendar', level: 1 })).toBeVisible()
  })

  it('turns sign-ups off for a meeting unless the coach chose otherwise', async () => {
    const user = userEvent.setup()
    renderAt('/calendar/new')
    const signUps = await screen.findByRole('checkbox', { name: /Riders sign up/ })
    expect(signUps).toBeChecked()
    await user.selectOptions(screen.getByLabelText('Kind'), 'meeting')
    expect(signUps).not.toBeChecked()
    await user.click(signUps)
    await user.selectOptions(screen.getByLabelText('Kind'), 'other')
    expect(signUps).toBeChecked()
  })

  it('keeps the form from staff who are not the coach', async () => {
    renderAt('/calendar/new', VIEWER)
    expect(
      await screen.findByText('Only the coach can create and edit events.'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Create Event' })).not.toBeInTheDocument()
  })

  it('deletes an event after confirming', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    renderAt('/calendar/mock-meeting')
    await user.click(await screen.findByRole('button', { name: 'Delete' }))
    await waitFor(() => {
      expect(window.location.hash).toBe('#/calendar')
    })
    await screen.findByText('Winter Camp (Mock)')
    expect(screen.queryByText('Season Kick-Off (Mock)')).not.toBeInTheDocument()
  })
})
