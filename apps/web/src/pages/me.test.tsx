import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AuthState } from '@/auth/auth-context.ts'
import { resetMockCalendar } from '@/data/calendar.ts'
import { MOCK_RIDERS } from '@/data/mock/riders.ts'
import { resetMockProfile } from '@/data/rider-contact.ts'
import { renderAt } from '@/test/render-app.tsx'

const me = MOCK_RIDERS[0]
if (!me) throw new Error('no mock rider')
const RIDER: AuthState = { status: 'rider', email: 'rider@example.com', athleteId: me.id }

describe('Rider portal', () => {
  afterEach(() => {
    resetMockCalendar()
    sessionStorage.clear()
    resetMockProfile()
    window.location.hash = ''
    vi.restoreAllMocks()
  })

  it('lands a rider on her calendar with her events marked Going', async () => {
    renderAt('/', RIDER)
    expect(await screen.findByRole('heading', { name: 'Calendar', level: 1 })).toBeInTheDocument()
    const camp = await screen.findByRole('link', { name: /Winter Camp \(Mock\)/ })
    expect(within(camp).getByText('Going')).toBeInTheDocument()
    const race = screen.getByRole('link', { name: /Leipzig Kriterium \(Mock\)/ })
    expect(within(race).queryByText('Going')).not.toBeInTheDocument()
    expect(camp).toHaveAttribute('href', '/#/me/calendar/mock-camp')
  })

  it('shows only her events under Going', async () => {
    const user = userEvent.setup()
    renderAt('/me/calendar', RIDER)
    await user.click(await screen.findByRole('button', { name: /^Going/ }))
    expect(screen.getByText('Winter Camp (Mock)')).toBeInTheDocument()
    expect(screen.queryByText('Leipzig Kriterium (Mock)')).not.toBeInTheDocument()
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

    expect(await screen.findByRole('heading', { name: 'Saturday Coffee Ride' })).toBeInTheDocument()
    expect(screen.getByText('Athlete Event')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Edit' })).toBeInTheDocument()
    const going = screen.getByRole('region', { name: /Who's Going/ })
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

  it('lets her edit location and Instagram, not her name or date of birth', async () => {
    const user = userEvent.setup()
    renderAt('/me/profile', RIDER)
    const details = await screen.findByRole('region', { name: 'Details' })
    expect(within(details).getByText(me.name)).toBeInTheDocument()
    expect(
      within(details).getByText('To correct your name or date of birth, ask the coach.'),
    ).toBeVisible()
    expect(within(details).getAllByRole('textbox')).toHaveLength(2)

    await user.type(within(details).getByLabelText('Instagram'), 'not a handle!')
    await user.click(within(details).getByRole('button', { name: 'Save Details' }))
    expect(await within(details).findByText(/Use your Instagram handle/)).toBeInTheDocument()

    await user.clear(within(details).getByLabelText('Instagram'))
    await user.type(within(details).getByLabelText('Instagram'), 'https://instagram.com/Rider.One/')
    await user.type(within(details).getByLabelText('Location'), 'Leipzig')
    await user.click(within(details).getByRole('button', { name: 'Save Details' }))
    expect(await within(details).findByText('Saved.')).toBeInTheDocument()
    await waitFor(() => {
      expect(within(details).getByLabelText('Instagram')).toHaveValue('Rider.One')
    })
  })

  it('refuses a file that is not a photo before uploading', async () => {
    const user = userEvent.setup({ applyAccept: false })
    renderAt('/me/profile', RIDER)
    const input = await screen.findByLabelText('Choose a photo')
    await user.upload(input, new File(['%PDF'], 'cv.pdf', { type: 'application/pdf' }))
    expect(await screen.findByText('Choose a JPEG, PNG or WebP photo.')).toBeInTheDocument()
  })
})
