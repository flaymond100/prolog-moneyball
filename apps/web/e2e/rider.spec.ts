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

test('rider: a staff link lands on her calendar; she signs up for a race', async ({ page }) => {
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
  await expect(page).toHaveURL(/#\/me\/calendar$/)
  await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(0)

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
