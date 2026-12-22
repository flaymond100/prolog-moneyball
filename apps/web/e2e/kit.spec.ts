import { expect, test } from '@playwright/test'
import { signedIn, staffRow } from './session.ts'

// TODO 15.1 AC: a rider orders kit on a phone, against a stubbed database.
// Prices are invented.

// Runs in the browser; e2e code is typed without the DOM lib.
declare const document: { documentElement: { scrollWidth: number; clientWidth: number } }

const product = (n: number, name: string, more: object = {}) => ({
  id: `20000000-0000-0000-0000-00000000000${String(n)}`,
  name,
  description: 'Short sleeve, close race fit.',
  sizes: ['2XS', 'XS', 'S', 'M'],
  price_cents: 4000,
  min_pieces: 5,
  product_url: 'https://example.com/product',
  leg_length_allowed: false,
  team_kit: true,
  active: true,
  sort_order: n,
  ...more,
})
const PRODUCTS = [
  product(1, 'Reactive Jersey'),
  product(2, 'X Print Bib Shorts', { leg_length_allowed: true }),
  product(3, 'Frontier Print Aerosuit (gravel)', { team_kit: false, price_cents: 2550 }),
]

test('rider: she orders kit on a phone; a refusal after the deadline is shown', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await page.route('**/rest/v1/**', (route) => route.fulfill({ json: [] }))
  await page.route('**/auth/v1/**', (route) => route.fulfill({ status: 404, json: {} }))
  await signedIn(page)
  await staffRow(page, null)
  await page.route('**/rest/v1/rider_accounts?**', (route) =>
    route.fulfill({ json: [{ athlete_id: 'seed-01' }] }),
  )
  await page.route('**/rest/v1/v_kit_rounds?**', (route) =>
    route.fulfill({
      json: [
        {
          id: 'r1',
          name: 'Kit 2027',
          closes_at: '2026-12-29T23:00:00+00:00',
          payment_due_on: '2027-01-12',
          payment_code: 'KIT27',
          status: 'open',
        },
      ],
    }),
  )
  await page.route('**/rest/v1/kit_products?**', (route) => route.fulfill({ json: PRODUCTS }))
  await page.route('**/rest/v1/kit_participants?**', (route) =>
    route.fulfill({ json: [{ id: 'p1' }] }),
  )
  // Two design pictures, from the private bucket.
  await page.route('**/storage/v1/object/list/kit-design', (route) =>
    route.fulfill({ json: [{ name: '1-jersey.webp' }, { name: '2-bib-shorts.webp' }] }),
  )
  await page.route('**/storage/v1/object/sign/kit-design', (route) =>
    route.fulfill({
      json: ['1-jersey.webp', '2-bib-shorts.webp'].map((path) => ({
        path,
        error: null,
        signedURL: `/object/sign/kit-design/${path}?token=t`,
      })),
    }),
  )
  await page.route('**/storage/v1/object/sign/kit-design/*', (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="3" height="2"/>',
    }),
  )
  // What the server holds once she has saved.
  let saved = false
  await page.route('**/rest/v1/v_kit_orders?**', (route) =>
    route.fulfill({
      json: saved
        ? [
            {
              id: 'o1',
              participant_id: 'p1',
              saved_at: '2026-12-22T13:03:00+00:00',
              amount_due_cents: 5100,
              payment_status: 'not_final',
            },
          ]
        : [],
    }),
  )
  const line = { team_kit: true, leg_cm: 0, quantity: 1, unit_price_cents: 0, cancelled: false }
  await page.route('**/rest/v1/kit_order_lines?**', (route) =>
    route.fulfill({
      json: [
        { ...line, product_id: PRODUCTS[0]?.id, size: 'S' },
        { ...line, product_id: PRODUCTS[1]?.id, size: 'XS', leg_cm: 2 },
        {
          product_id: PRODUCTS[2]?.id,
          team_kit: false,
          size: 'M',
          leg_cm: 0,
          quantity: 2,
          unit_price_cents: 2550,
          cancelled: false,
        },
      ],
    }),
  )
  let closed = false
  await page.route('**/rest/v1/rpc/save_kit_order', (route) => {
    if (!closed) {
      saved = true
      return route.fulfill({ json: [{ order_id: 'o1', paid_mark_cleared: false }] })
    }
    return route.fulfill({
      status: 400,
      json: {
        code: 'P0001',
        message: 'Orders closed on 29 December 2026. Ask the coach if something is wrong.',
      },
    })
  })

  await page.goto('#/me')
  const tabs = page.getByRole('navigation', { name: 'Rider tabs' })
  await tabs.getByRole('link', { name: 'Kit' }).click()
  await expect(page.getByRole('heading', { name: 'Kit 2027', level: 1 })).toBeVisible()
  await expect(tabs.getByRole('link')).toHaveCount(4)

  const design = page.getByRole('region', { name: 'Kit Design' })
  await expect(design.getByRole('link')).toHaveText([/^Jersey/, /^Bib Shorts/])

  await page.getByLabel('Size of Reactive Jersey', { exact: true }).selectOption('S')
  await page.getByLabel('Size of X Print Bib Shorts', { exact: true }).selectOption('XS')
  await page.getByLabel('Leg Length of X Print Bib Shorts').selectOption('+2 cm')
  await page.getByRole('button', { name: 'Add Frontier Print Aerosuit (gravel)' }).click()
  await page.getByLabel('Size of extra Frontier Print Aerosuit (gravel)').selectOption('M')
  await page.getByRole('button', { name: 'One More Frontier Print Aerosuit (gravel)' }).click()

  // The total and Save Order stay in reach, above the tabs; nothing scrolls sideways.
  const save = page.getByRole('button', { name: 'Save Order' })
  await expect(save).toBeInViewport()
  await expect(page.getByText('€51.00')).toBeInViewport()
  const [saveBox, tabsBox] = [await save.boundingBox(), await tabs.boundingBox()]
  if (!saveBox || !tabsBox) throw new Error('no layout')
  expect(saveBox.y + saveBox.height).toBeLessThanOrEqual(tabsBox.y)
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(overflow).toBeLessThanOrEqual(0)

  const request = page.waitForRequest('**/rest/v1/rpc/save_kit_order')
  await save.click()
  // No price leaves the browser.
  expect((await request).postDataJSON()).toEqual({
    p_team: [
      { product_id: PRODUCTS[0]?.id, size: 'S', leg_cm: 0 },
      { product_id: PRODUCTS[1]?.id, size: 'XS', leg_cm: 2 },
    ],
    p_extra: [{ product_id: PRODUCTS[2]?.id, size: 'M', leg_cm: 0, quantity: 2 }],
  })
  await expect(page.getByText('The order is saved.')).toBeInViewport()

  closed = true
  await save.click()
  await expect(page.getByRole('alert')).toHaveText(
    'Orders closed on 29 December 2026. Ask the coach if something is wrong.',
  )
})
