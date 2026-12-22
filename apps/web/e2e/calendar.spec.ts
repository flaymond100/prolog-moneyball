import { expect, test } from '@playwright/test'
import { signedIn, staffRow } from './session.ts'

// TODO 13.3 AC: the staff Calendar against a stubbed database.

// Runs in the browser; e2e code is typed without the DOM lib.
declare const document: { documentElement: { scrollWidth: number; clientWidth: number } }
declare const localStorage: { setItem(key: string, value: string): void }

const EVENT = {
  id: '5eed0000-0000-4000-8000-000000000002',
  kind: 'training_camp',
  title: 'Winter Camp',
  start_date: '2099-01-10',
  end_date: '2099-01-20',
  location: 'Calpe',
  country: 'Spain',
  race_category: null,
  website: null,
  status: 'planned',
  description: 'Base block before the season.',
  takes_sign_ups: true,
  hotel: 'Hotel Bahía\nhttps://example.com/hotel',
  travel: 'Fly BER to ALC.',
  schedule: null,
  other_info: null,
  updated_at: '2026-12-17T10:00:00Z',
}

test.beforeEach(async ({ page }) => {
  await page.route('**/rest/v1/**', (route) => route.fulfill({ json: [] }))
  await page.route('**/auth/v1/**', (route) => route.fulfill({ status: 404, json: {} }))
  await page.route('**/rest/v1/events?**', (route) => route.fulfill({ json: [EVENT] }))
  await page.route('**/rest/v1/rpc/event_roster', (route) =>
    route.fulfill({
      json: [
        {
          event_id: EVENT.id,
          athlete_id: 'seed-02',
          name: 'Seed Rider',
          avatar_path: null,
          comment: '1 free seat in my car',
          created_at: '2026-12-17T10:00:00Z',
          updated_at: '2026-12-17T10:00:00Z',
        },
      ],
    }),
  )
})

test('staff: the Calendar lists events and opens one with its logistics', async ({ page }) => {
  await signedIn(page)
  await staffRow(page, 'viewer')
  await page.goto('#/calendar')

  await expect(page.getByRole('heading', { name: 'Calendar', level: 1 })).toBeVisible()
  await expect(page.getByRole('link', { name: 'New Event' })).toHaveCount(0)
  await page.getByRole('link', { name: /Winter Camp/ }).click()

  await expect(page.getByRole('heading', { name: 'Winter Camp', level: 1 })).toBeVisible()
  await expect(page.getByText('10–20 January 2099 · Calpe, Spain')).toBeVisible()
  await expect(page.getByRole('link', { name: 'https://example.com/hotel' })).toBeVisible()
  await expect(page.getByText('1 free seat in my car')).toBeVisible()

  // The deep link survives a reload.
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Winter Camp', level: 1 })).toBeVisible()
})

test('coach: on a 360 px phone the Calendar fits without scrolling sideways', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await signedIn(page)
  await staffRow(page, 'coach')
  // The staff menu stays open on a phone until collapsed (lib/sidebar-collapsed.ts).
  await page.addInitScript(() => {
    localStorage.setItem('prolog-moneyball-sidebar-collapsed', '1')
  })
  await page.goto('#/calendar?mandatory=true')

  await expect(page.getByRole('heading', { name: 'Calendar 2099', level: 1 })).toBeVisible()
  await expect(page.getByRole('button', { name: /^Mandatory 0/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await expect(page.getByText('No events match these filters.')).toBeVisible()
  const newEvent = page.getByRole('link', { name: 'New Event' })
  await expect(newEvent).toBeVisible()
  expect(await newEvent.boundingBox()).toMatchObject({ width: 44, height: 44 })
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(overflow).toBeLessThanOrEqual(0)
})

test('coach: the Calendar offers New Event and editing', async ({ page }) => {
  await signedIn(page)
  await staffRow(page, 'coach')
  await page.goto(`#/calendar/${EVENT.id}`)
  await expect(page.getByRole('link', { name: 'Edit Event' })).toBeVisible()
  await page.getByRole('link', { name: 'Edit Event' }).click()
  await expect(page.getByLabel('Title')).toHaveValue('Winter Camp')
})
