import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthState } from '@/auth/auth-context.ts'
import { resetMockCalendar } from '@/data/calendar.ts'
import { MOCK_RIDERS } from '@/data/mock/riders.ts'
import { resetMockCalendarEmails } from '@/data/notification-preferences.ts'
import { resetMockProfile } from '@/data/rider-contact.ts'
import { renderAt } from '@/test/render-app.tsx'

const me = MOCK_RIDERS[0]
if (!me) throw new Error('no mock rider')
const RIDER: AuthState = { status: 'rider', email: 'rider@example.com', athleteId: me.id }

describe('Rider portal', () => {
  // The mock calendar sits around "today": pin it so every upcoming mock event falls in 2027.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-03-01T10:00:00Z') })
    resetMockCalendar()
  })

  afterEach(() => {
    vi.useRealTimers()
    resetMockCalendar()
    sessionStorage.clear()
    localStorage.clear()
    resetMockProfile()
    resetMockCalendarEmails()
    window.location.hash = ''
    vi.restoreAllMocks()
  })

  it('lands a rider on her dashboard, where she signs up for a race and withdraws', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const { router } = renderAt('/', RIDER)
    expect(await screen.findByRole('heading', { name: /^Hey/, level: 1 })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/me')
    const next = screen.getByRole('region', { name: 'Next Race' })
    expect(next).toHaveTextContent('No more races on your plan.')

    await user.click(screen.getByRole('button', { name: 'Show 1 other race you could join' }))
    await user.click(screen.getByRole('button', { name: 'Sign Up for Leipzig Kriterium (Mock)' }))
    await waitFor(() => {
      expect(next).toHaveTextContent('45 days to Leipzig Kriterium (Mock)')
    })
    expect(screen.queryByRole('region', { name: 'Other Races' })).not.toBeInTheDocument()

    await user.click(
      await screen.findByRole('button', { name: 'Withdraw from Leipzig Kriterium (Mock)' }),
    )
    await waitFor(() => {
      expect(next).toHaveTextContent('No more races on your plan.')
    })
  })

  it('shows her calendar with her events marked Going', async () => {
    renderAt('/me/calendar', RIDER)
    expect(await screen.findByRole('heading', { name: /^Calendar/, level: 1 })).toBeInTheDocument()
    const camp = await screen.findByRole('link', { name: /Winter Camp \(Mock\)/ })
    expect(camp).toHaveAttribute('href', '/#/me/calendar/mock-camp')
    expect(
      await screen.findByRole('button', { name: 'Going to Winter Camp (Mock)' }),
    ).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Join Leipzig Kriterium (Mock)' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
    // A meeting takes no sign-ups: no button.
    expect(screen.queryByRole('button', { name: /Season Kick-Off/ })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Propose Event' })).toBeInTheDocument()
  })

  it('shows only her events under Going', async () => {
    const user = userEvent.setup()
    renderAt('/me/calendar', RIDER)
    await user.click(await screen.findByRole('button', { name: 'Going 1' }))
    expect(screen.getByText('Winter Camp (Mock)')).toBeInTheDocument()
    expect(screen.queryByText('Leipzig Kriterium (Mock)')).not.toBeInTheDocument()
  })

  it('joins an event from the list and withdraws again, without opening it', async () => {
    const user = userEvent.setup()
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
    const { router } = renderAt('/me/calendar', RIDER)
    const join = await screen.findByRole('button', { name: 'Join Leipzig Kriterium (Mock)' })
    await user.click(join)
    const going = await screen.findByRole('button', { name: 'Going to Leipzig Kriterium (Mock)' })
    expect(going).toHaveAttribute('aria-pressed', 'true')
    expect(router.state.location.pathname).toBe('/me/calendar')
    const row = going.closest('li')
    if (!row) throw new Error('no row')
    await waitFor(() => {
      expect(within(row).getAllByText(/1 going/).length).toBeGreaterThan(0)
    })

    await user.click(going)
    expect(confirm).toHaveBeenCalledWith('Withdraw from Leipzig Kriterium (Mock)?')
    expect(
      await screen.findByRole('button', { name: 'Join Leipzig Kriterium (Mock)' }),
    ).toHaveAttribute('aria-pressed', 'false')
  })

  it('sends staff who open a rider link to their own Calendar', async () => {
    renderAt('/me/calendar')
    expect(await screen.findByRole('link', { name: 'New Event' })).toBeInTheDocument()
    expect(window.location.hash).toBe('#/calendar')
  })

  it('signs her up with a comment, shows it to the team, then withdraws', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    renderAt('/me/calendar/mock-race', RIDER)

    const panel = await screen.findByRole('region', { name: 'Your Sign-Up' })
    expect(within(panel).getByText(/You can sign up or withdraw until/)).toBeInTheDocument()
    await user.type(within(panel).getByRole('textbox'), 'Train from Dresden')
    await user.click(within(panel).getByRole('button', { name: 'Sign Up' }))

    expect(await within(panel).findByText('You are going.')).toBeInTheDocument()
    const going = await screen.findByRole('region', { name: "Who's Going (1)" })
    expect(within(going).getByText(me.name)).toBeInTheDocument()
    expect(within(going).getByText('Train from Dresden')).toBeInTheDocument()

    await user.clear(within(panel).getByRole('textbox'))
    await user.type(within(panel).getByRole('textbox'), '1 free seat')
    await user.click(within(panel).getByRole('button', { name: 'Save Comment' }))
    expect(await within(panel).findByText('Saved.')).toBeInTheDocument()
    expect(await within(going).findByText('1 free seat')).toBeInTheDocument()

    await user.click(within(panel).getByRole('button', { name: 'Withdraw' }))
    expect(await screen.findByRole('region', { name: "Who's Going (0)" })).toBeInTheDocument()
    expect(within(panel).getByRole('button', { name: 'Sign Up' })).toBeInTheDocument()
  })

  it('proposes her own athlete event, goes to it and may edit it', async () => {
    const user = userEvent.setup()
    renderAt('/me/calendar', RIDER)
    await user.click(await screen.findByRole('link', { name: 'Propose Event' }))
    expect(await screen.findByRole('heading', { name: 'Propose an Event' })).toBeInTheDocument()
    expect(screen.queryByText('Show on the public website')).not.toBeInTheDocument()
    expect(screen.queryByText('Mandatory for the team')).not.toBeInTheDocument()

    await user.type(screen.getByLabelText('Title'), 'Saturday Coffee Ride')
    await user.type(screen.getByLabelText('Start Date'), '2099-04-04')
    await user.type(screen.getByLabelText('End Date'), '2099-04-04')
    await user.click(screen.getByRole('button', { name: 'Propose Event' }))

    const panel = await screen.findByRole('dialog', { name: 'Saturday Coffee Ride' })
    expect(within(panel).getByRole('heading', { name: 'Saturday Coffee Ride' })).toBeInTheDocument()
    expect(within(panel).getByText(/Rider-organised by/)).toBeInTheDocument()
    expect(within(panel).getByRole('link', { name: 'Edit' })).toBeInTheDocument()
    const going = within(panel).getByRole('region', { name: /Who's Going/ })
    expect(within(going).getByText(me.name)).toBeInTheDocument()
  })

  it("cannot edit a teammate's athlete event", async () => {
    renderAt('/me/calendar/mock-athlete', RIDER)
    expect(
      await screen.findByRole('heading', { name: 'Gravel Weekend (Mock)' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Edit' })).not.toBeInTheDocument()
  })

  it('shows the logistics, with no staff controls', async () => {
    renderAt('/me/calendar/mock-camp', RIDER)
    const logistics = await screen.findByRole('region', { name: 'Logistics' })
    expect(within(logistics).getByRole('link', { name: 'https://example.com/hotel' })).toBeVisible()
    expect(screen.queryByRole('link', { name: 'Edit Event' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Rider to add')).not.toBeInTheDocument()
  })

  it('asks for no sign-up where everyone attends', async () => {
    renderAt('/me/calendar/mock-meeting', RIDER)
    expect(await screen.findByText('No sign-up needed: this event is for everyone.')).toBeVisible()
    expect(screen.queryByRole('region', { name: 'Your Sign-Up' })).not.toBeInTheDocument()
  })

  it('freezes her sign-up once the event has started', async () => {
    renderAt('/me/calendar/mock-past', RIDER)
    const panel = await screen.findByRole('region', { name: 'Your Sign-Up' })
    expect(within(panel).getByText('You are going.')).toBeInTheDocument()
    expect(within(panel).getByText('To change your sign-up now, ask the coach.')).toBeVisible()
    expect(within(panel).queryByRole('button', { name: 'Withdraw' })).not.toBeInTheDocument()
  })

  it('lets her edit her location, not her name or date of birth', async () => {
    const user = userEvent.setup()
    renderAt('/me/profile', RIDER)
    const details = await screen.findByRole('region', { name: 'Details' })
    expect(within(details).getByText(me.name)).toBeInTheDocument()
    expect(
      within(details).getByText('To correct your name or date of birth, ask the coach.'),
    ).toBeVisible()
    expect(within(details).getAllByRole('textbox')).toHaveLength(1)
    expect(within(details).queryByLabelText('Instagram')).not.toBeInTheDocument()

    await user.type(within(details).getByLabelText('Location'), 'x'.repeat(101))
    await user.click(within(details).getByRole('button', { name: 'Save Details' }))
    expect(await within(details).findByText(/under 100 characters/)).toBeInTheDocument()

    await user.clear(within(details).getByLabelText('Location'))
    await user.type(within(details).getByLabelText('Location'), 'Leipzig')
    await user.click(within(details).getByRole('button', { name: 'Save Details' }))
    expect(await within(details).findByText('Saved.')).toBeInTheDocument()
    await waitFor(() => {
      expect(within(details).getByLabelText('Location')).toHaveValue('Leipzig')
    })
  })

  it('lets her switch calendar emails off and on in My Profile', async () => {
    const user = userEvent.setup()
    renderAt('/me/profile', RIDER)
    const panel = await screen.findByRole('region', { name: 'Email Notifications' })
    const toggle = within(panel).getByRole('switch', { name: 'Email Me Calendar Changes' })
    await waitFor(() => {
      expect(toggle).toHaveAttribute('aria-checked', 'true')
    })
    expect(toggle).toHaveAccessibleDescription(/mandatory events are always sent/)
    await user.click(toggle)
    await waitFor(() => {
      expect(toggle).toHaveAttribute('aria-checked', 'false')
    })
    await user.click(toggle)
    await waitFor(() => {
      expect(toggle).toHaveAttribute('aria-checked', 'true')
    })
  })

  it('shows her avatar beside Sign Out, linking to My Profile', async () => {
    renderAt('/me/calendar', RIDER)
    const link = await screen.findByRole('link', { name: `My Profile (${me.name})` })
    expect(link).toHaveAttribute('href', expect.stringMatching(/#\/me\/profile$/))
  })

  it('collapses her menu to icons and remembers it', async () => {
    const user = userEvent.setup()
    renderAt('/me/calendar', RIDER)
    const menu = await screen.findByRole('navigation', { name: 'Rider' })
    await user.click(within(menu).getByRole('button', { name: 'Collapse Menu' }))
    expect(within(menu).getByRole('button', { name: 'Expand Menu' })).toHaveAttribute(
      'aria-expanded',
      'false',
    )
    expect(within(menu).getByRole('link', { name: 'Calendar' })).toHaveAttribute(
      'title',
      'Calendar',
    )
    expect(localStorage.getItem('prolog-moneyball-sidebar-collapsed')).toBe('1')
  })

  it('refuses a file that is not a photo before uploading', async () => {
    const user = userEvent.setup({ applyAccept: false })
    renderAt('/me/profile', RIDER)
    const input = await screen.findByLabelText('Choose a photo')
    await user.upload(input, new File(['%PDF'], 'cv.pdf', { type: 'application/pdf' }))
    expect(await screen.findByText('Choose a JPEG, PNG or WebP photo.')).toBeInTheDocument()
  })
})
