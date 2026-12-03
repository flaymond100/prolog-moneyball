import { expect, test, type Page } from '@playwright/test'

// TODO 4.1 AC: staff and non-staff paths. The e2e build points at a
// placeholder Supabase URL (see `test:e2e`), and these tests answer its auth
// and REST calls, so CI needs no live project.

const USER_ID = '00000000-0000-0000-0000-0000000000aa'
const EMAIL = 'staff@prolog.test'

// The init script runs in the browser; e2e code is typed without the DOM lib.
declare const localStorage: { setItem(key: string, value: string): void }

/** Starts the page with a stored session, as after following a magic link. */
async function signedIn(page: Page) {
  const session = JSON.stringify({
    access_token: 'e2e-access-token',
    refresh_token: 'e2e-refresh-token',
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: {
      id: USER_ID,
      aud: 'authenticated',
      role: 'authenticated',
      email: EMAIL,
      app_metadata: {},
      user_metadata: {},
      created_at: '2026-11-01T00:00:00Z',
    },
  })
  // Same key as `storageKey` in src/lib/supabase.ts.
  await page.addInitScript((value) => {
    localStorage.setItem('prolog-moneyball-auth', value)
  }, session)
}

/** Answers the staff lookup with this role, or with no row. */
async function staffRow(page: Page, role: string | null) {
  await page.route('**/rest/v1/staff?**', (route) =>
    route.fulfill({ json: role ? [{ role }] : [] }),
  )
}

test.beforeEach(async ({ page }) => {
  // Every other REST read answers as an empty database; routes added later
  // (the staff lookup) take precedence.
  await page.route('**/rest/v1/**', (route) => route.fulfill({ json: [] }))
  await page.route('**/auth/v1/**', (route) => {
    const url = route.request().url()
    if (url.includes('/otp')) return route.fulfill({ json: {} })
    if (url.includes('/logout')) return route.fulfill({ status: 204 })
    return route.fulfill({ status: 404, json: {} })
  })
})

test('signed out: every staff view asks for a sign-in link', async ({ page }) => {
  await page.goto('#/compare')
  await expect(page.getByRole('heading', { name: 'Sign In' })).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(0)

  const otp = page.waitForRequest('**/auth/v1/otp**')
  await page.getByLabel('Email').fill(EMAIL)
  await page.getByRole('button', { name: 'Send Sign-In Link' }).click()
  const body = (await otp).postDataJSON() as { email: string; create_user: boolean }
  expect(body).toMatchObject({ email: EMAIL, create_user: false })
  await expect(page.getByRole('heading', { name: 'Check Your Email' })).toBeVisible()
})

test('staff: signed in with their role, then signed out', async ({ page }) => {
  await signedIn(page)
  await staffRow(page, 'analyst')
  await page.goto('#/squad')

  await expect(page.getByRole('heading', { name: 'Squad', level: 1 })).toBeVisible()
  await expect(page.getByText(`${EMAIL} · Analyst`)).toBeVisible()
  // The mock role switcher is for dev builds only.
  await expect(page.getByLabel('Viewing As')).toHaveCount(0)

  await page.getByRole('button', { name: 'Sign Out' }).click()
  await expect(page.getByRole('heading', { name: 'Sign In' })).toBeVisible()
})

test('staff: role-aware settings follow the real role', async ({ page }) => {
  await signedIn(page)
  await staffRow(page, 'coach')
  await page.goto('#/settings')
  await expect(page.getByRole('heading', { name: 'PA Priors' })).toBeVisible()
})

test('staff: the top bar switches theme and remembers it after reload', async ({ page }) => {
  await signedIn(page)
  await staffRow(page, 'coach')
  await page.goto('#/docs')

  const toggle = page.getByRole('banner').getByRole('button', { name: 'Dark Mode' })
  const diagram = page.locator('.docs-prose svg[id^="mermaid-"]')
  await expect(toggle).toHaveAttribute('aria-pressed', 'false')
  await expect(diagram).toHaveAttribute('id', /-neutral$/)
  await toggle.press('Enter')
  await expect(toggle).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark')
  await expect(diagram).toHaveAttribute('id', /-dark$/)

  await page.reload()
  await expect(toggle).toHaveAttribute('aria-pressed', 'true')
  await expect(diagram).toHaveAttribute('id', /-dark$/)
  await toggle.click()
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'light')
  await expect(diagram).toHaveAttribute('id', /-neutral$/)

  await page.setViewportSize({ width: 390, height: 844 })
  await expect(toggle).toBeInViewport({ ratio: 1 })
})

test('staff: a rider profile shows the 60-day threshold card', async ({ page }) => {
  await signedIn(page)
  await staffRow(page, 'coach')
  await page.route('**/rest/v1/athletes?**', (route) =>
    route.fulfill({ json: [{ id: 'seed-01', name: 'Seed Rider' }] }),
  )
  await page.route('**/rest/v1/v_cp_estimates?**', (route) =>
    route.fulfill({
      json: [
        {
          athlete_id: 'seed-01',
          as_of: new Date().toISOString().slice(0, 10),
          status: 'ok',
          confidence: 'medium',
          cp_w: 240,
          cp_wkg: 4.0,
          w_prime_j: 15000,
          ftp_w: 247,
          ftp_wkg: 4.12,
          efforts: [
            { activityId: 'r1', date: '2026-11-20', durationS: 180, watts: 323 },
            { activityId: 'r2', date: '2026-11-22', durationS: 1200, watts: 252 },
          ],
          reasons: [],
        },
      ],
    }),
  )
  await page.goto('#/riders/seed-01')

  const card = page.getByRole('region', { name: 'Threshold (60-Day Model)' })
  await expect(card).toBeVisible()
  await expect(card.getByText('240 W · 4.00 W/kg')).toBeVisible()
  await expect(card.getByRole('button', { name: 'Copy FTP' })).toBeEnabled()
})

test('not on the staff list: no access, and sign out', async ({ page }) => {
  await signedIn(page)
  await staffRow(page, null)
  await page.goto('#/squad')

  await expect(page.getByRole('heading', { name: 'No Access' })).toBeVisible()
  await expect(page.getByText(`signed in as ${EMAIL}`)).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(0)

  await page.getByRole('button', { name: 'Sign Out' }).click()
  await expect(page.getByRole('heading', { name: 'Sign In' })).toBeVisible()
})
