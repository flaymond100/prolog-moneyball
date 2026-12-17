import type { Page } from '@playwright/test'

// A signed-in browser for e2e tests. The e2e build points at a placeholder
// Supabase URL (see `test:e2e`); each test answers its auth and REST calls.

export const USER_ID = '00000000-0000-0000-0000-0000000000aa'
export const EMAIL = 'staff@prolog.test'

// The init script runs in the browser; e2e code is typed without the DOM lib.
declare const localStorage: { setItem(key: string, value: string): void }

/** Starts the page with a stored session, as after following a magic link. */
export async function signedIn(page: Page) {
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
export async function staffRow(page: Page, role: string | null) {
  await page.route('**/rest/v1/staff?**', (route) =>
    route.fulfill({ json: role ? [{ role }] : [] }),
  )
}
