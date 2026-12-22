import { expect, test, type Page } from '@playwright/test'
import { signedIn, staffRow } from './session.ts'

// TODO 13.5 AC: the rider portal against a stubbed database.

const EVENT = {
  id: '5eed0000-0000-4000-8000-000000000003',
  kind: 'race',
  title: 'Leipzig Kriterium',
  start_date: '2099-02-14',
  end_date: '2099-02-14',
  location: 'Leipzig',
  country: 'Germany',
  race_category: '1.2',
  website: null,
  status: 'planned',
  description: 'Flat circuit, 40 laps.',
  takes_sign_ups: true,
  hotel: null,
  travel: 'Meet at the service course at 08:00.',
  schedule: null,
  other_info: null,
  updated_at: '2026-12-17T10:00:00Z',
}

async function asRider(page: Page) {
  await signedIn(page)
  await staffRow(page, null)
  await page.route('**/rest/v1/rider_accounts?**', (route) =>
    route.fulfill({ json: [{ athlete_id: 'seed-01' }] }),
  )
}

test.beforeEach(async ({ page }) => {
  await page.route('**/rest/v1/**', (route) => route.fulfill({ json: [] }))
  await page.route('**/auth/v1/**', (route) => {
    if (route.request().url().includes('/logout')) return route.fulfill({ status: 204 })
    return route.fulfill({ status: 404, json: {} })
  })
  await page.route('**/rest/v1/events?**', (route) => route.fulfill({ json: [EVENT] }))
  await page.route('**/rest/v1/rpc/my_rider_profile', (route) =>
    route.fulfill({
      json: [
        {
          athlete_id: 'seed-01',
          name: 'Alma Kessler',
          date_of_birth: '2001-05-04',
          location: 'Leipzig',
          avatar_path: null,
        },
      ],
    }),
  )
})

test('rider: a staff link lands on her dashboard; she signs up for a race', async ({ page }) => {
  await asRider(page)
  let roster: unknown[] = []
  await page.route('**/rest/v1/rpc/event_roster', (route) => route.fulfill({ json: roster }))
  await page.route('**/rest/v1/event_entries**', async (route) => {
    const body = route.request().postDataJSON() as { comment: string | null }
    roster = [
      {
        event_id: EVENT.id,
        athlete_id: 'seed-01',
        name: 'Alma Kessler',
        avatar_path: null,
        comment: body.comment,
        created_at: '2026-12-17T10:00:00Z',
        updated_at: '2026-12-17T10:00:00Z',
      },
    ]
    await route.fulfill({ status: 201, body: '' })
  })

  await page.goto('#/squad')
  await expect(page).toHaveURL(/#\/me$/)
  await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(0)

  await page.getByRole('link', { name: 'Team Calendar' }).click()
  await page.getByRole('link', { name: /Leipzig Kriterium/ }).click()
  await expect(page.getByRole('heading', { name: 'Leipzig Kriterium', level: 1 })).toBeVisible()
  await expect(page.getByText('Meet at the service course at 08:00.')).toBeVisible()

  const signUp = page.getByRole('region', { name: 'Your Sign-Up' })
  await signUp.getByRole('textbox').fill('1 free seat in my car')
  const request = page.waitForRequest('**/rest/v1/event_entries**')
  await signUp.getByRole('button', { name: 'Sign Up' }).click()
  expect((await request).postDataJSON()).toEqual({
    event_id: EVENT.id,
    athlete_id: 'seed-01',
    comment: '1 free seat in my car',
  })
  await expect(signUp.getByText('You are going.')).toBeVisible()
  await expect(page.getByRole('region', { name: "Who's Going (1)" })).toContainText(
    '1 free seat in my car',
  )
})

test('rider: she zooms the season timeline and opens an event from it', async ({ page }) => {
  // No animation: CI draws the 3D scene without a graphics card.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 1440, height: 900 })
  await asRider(page)
  // The dashboard shows one season: next year's holds at any time of the year.
  const year = String(new Date().getFullYear() + 1)
  const race = { ...EVENT, start_date: `${year}-02-14`, end_date: `${year}-02-14` }
  const meeting = {
    ...EVENT,
    id: '5eed0000-0000-4000-8000-000000000004',
    kind: 'meeting',
    title: 'Race Briefing',
    start_date: `${year}-06-10`,
    end_date: `${year}-06-10`,
    race_category: null,
    takes_sign_ups: false,
    team_event: true,
  }
  await page.route('**/rest/v1/events?**', (route) => route.fulfill({ json: [race, meeting] }))
  await page.route('**/rest/v1/rpc/event_roster', (route) =>
    route.fulfill({ json: [{ event_id: EVENT.id, athlete_id: 'seed-01', name: 'Alma Kessler' }] }),
  )
  await page.goto('#/me')
  const season = page.getByRole('region', { name: `Season ${year}` })
  const timeline = season.getByRole('group', { name: 'Timeline' })
  const race1 = season.getByRole('button', { name: /^Leipzig Kriterium/ })
  const meeting1 = season.getByRole('button', { name: /^Race Briefing/ })
  await expect(race1).toBeVisible()
  const x = async (label: typeof race1) => (await label.boundingBox())?.x ?? 0
  const apart = async () => (await x(meeting1)) - (await x(race1))
  await expect.poll(apart).toBeGreaterThan(200)
  const whole = await apart()

  // Buttons zoom in and back out.
  await season.getByRole('button', { name: 'Zoom In' }).click()
  await expect.poll(apart).toBeGreaterThan(whole * 1.5)

  // Dragging moves along the season and selects nothing.
  const before = await x(race1)
  await timeline.hover({ position: { x: 800, y: 380 } })
  await page.mouse.down()
  await page.mouse.move(500, 700, { steps: 5 })
  await page.mouse.up()
  await expect.poll(() => x(race1)).toBeLessThan(before - 100)
  const open = season.getByRole('link', { name: /^Open Event/ })
  await expect(open).toHaveAccessibleName('Open Event Leipzig Kriterium')

  await season.getByRole('button', { name: 'Whole Season' }).click()
  await expect.poll(async () => Math.abs((await apart()) - whole)).toBeLessThan(3)

  // Ctrl + scroll, which is also how a trackpad pinch arrives.
  await timeline.hover({ position: { x: 500, y: 380 } })
  await page.keyboard.down('Control')
  await page.mouse.wheel(0, -40)
  await page.keyboard.up('Control')
  await expect.poll(apart).toBeGreaterThan(whole * 1.2)
  await season.getByRole('button', { name: 'Whole Season' }).click()
  await expect.poll(async () => Math.abs((await apart()) - whole)).toBeLessThan(3)

  // A click in the 3D scene itself, on the pole under the label.
  const box = await meeting1.boundingBox()
  if (!box) throw new Error('no label')
  await page.mouse.click(box.x + box.width / 2, box.y + box.height + 15)
  await expect(open).toHaveAccessibleName('Open Event Race Briefing')
  await season.getByRole('button', { name: 'Previous Event' }).click()
  await expect(open).toHaveAccessibleName('Open Event Leipzig Kriterium')

  await meeting1.click()
  await season.getByRole('link', { name: 'Open Event Race Briefing' }).click()
  await expect(page).toHaveURL(new RegExp(`#/me/calendar/${meeting.id}$`))
  await expect(page.getByRole('heading', { name: 'Race Briefing', level: 1 })).toBeVisible()
})

test('rider: Join in the list rolls back when the database refuses it', async ({ page }) => {
  await asRider(page)
  await page.route('**/rest/v1/event_entries**', (route) =>
    route.fulfill({
      status: 403,
      json: { code: '42501', message: 'new row violates row-level security policy' },
    }),
  )
  await page.goto('#/me/calendar')
  const join = page.getByRole('button', { name: 'Join Leipzig Kriterium' })
  await join.click()
  await expect(page.getByRole('alert')).toHaveText('Sign-ups for this event are closed.')
  await expect(join).toHaveAttribute('aria-pressed', 'false')
  await expect(join).toHaveText(/^Join/)
  // The row did not open.
  await expect(page).toHaveURL(/#\/me\/calendar$/)
})

test('rider: My Profile shows her details on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await asRider(page)
  await page.goto('#/me/calendar')
  await page
    .getByRole('navigation', { name: 'Rider tabs' })
    .getByRole('link', { name: 'My Profile' })
    .click()

  await expect(page.getByRole('heading', { name: 'My Profile', level: 1 })).toBeVisible()
  await expect(page.getByText('4 May 2001')).toBeVisible()
  await expect(page.getByLabel('Location')).toHaveValue('Leipzig')
  await expect(page.getByLabel('Instagram')).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'My Profile (Alma Kessler)' })).toBeInViewport()
  await expect(page.getByRole('button', { name: 'Add Photo' })).toBeInViewport()
})
