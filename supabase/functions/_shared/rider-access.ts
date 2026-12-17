// Rider Access (TODO 13.1, KB §12): the coach creates or removes a rider's
// login. Called from Settings with the coach's session; the work runs with
// the service role, as the browser may not touch auth users.
//
// Create makes a confirmed login with no password and links it to the
// athlete. No invite email: the app signs in with PKCE magic links, which
// must be requested from the rider's own browser, so she requests one on
// the sign-in page. Remove deletes the login; the account row goes with it.

import { z } from 'zod'

export interface RiderAccessStore {
  /** The caller's user id when the bearer token is a valid session, else null. */
  userFromToken(token: string): Promise<string | null>
  /** The caller's staff role, or null when not staff. */
  staffRole(userId: string): Promise<string | null>
  athleteExists(athleteId: string): Promise<boolean>
  /** The login linked to the athlete, if any. */
  accountUserId(athleteId: string): Promise<string | null>
  /** Creates a confirmed login; 'exists' when the email already has one. */
  createUser(email: string): Promise<{ userId: string } | 'exists'>
  linkAccount(userId: string, athleteId: string, createdBy: string): Promise<void>
  deleteUser(userId: string): Promise<void>
}

const requestSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('create'),
    athleteId: z.string().min(1),
    email: z.string().trim().toLowerCase().pipe(z.email()),
  }),
  z.object({
    action: z.literal('remove'),
    athleteId: z.string().min(1),
  }),
])

export type RiderAccessRequest = z.infer<typeof requestSchema>

export interface RiderAccessResult {
  status: number
  body: { ok: true; userId?: string } | { error: string }
}

const fail = (status: number, error: string): RiderAccessResult => ({ status, body: { error } })

export function bearerToken(authorization: string | null): string | null {
  const match = /^Bearer\s+(\S+)$/i.exec(authorization ?? '')
  return match?.[1] ?? null
}

export async function handleRiderAccess(
  store: RiderAccessStore,
  token: string | null,
  body: unknown,
): Promise<RiderAccessResult> {
  if (!token) return fail(401, 'Sign in first.')
  const callerId = await store.userFromToken(token)
  if (!callerId) return fail(401, 'Your session has expired. Sign in again.')
  if ((await store.staffRole(callerId)) !== 'coach') {
    return fail(403, 'Only the coach can manage rider access.')
  }

  const parsed = requestSchema.safeParse(body)
  if (!parsed.success) return fail(400, 'Give a rider and, to create an account, a valid email.')
  const request = parsed.data

  if (!(await store.athleteExists(request.athleteId))) return fail(404, 'No such rider.')
  const existing = await store.accountUserId(request.athleteId)

  if (request.action === 'remove') {
    if (!existing) return fail(404, 'This rider has no account.')
    await store.deleteUser(existing)
    return { status: 200, body: { ok: true } }
  }

  if (existing) return fail(409, 'This rider already has an account.')
  const created = await store.createUser(request.email)
  if (created === 'exists') {
    return fail(409, 'This email already has an account (staff or another rider).')
  }
  try {
    await store.linkAccount(created.userId, request.athleteId, callerId)
  } catch (error) {
    // Never leave a login that is linked to nobody.
    await store.deleteUser(created.userId)
    throw error
  }
  return { status: 200, body: { ok: true, userId: created.userId } }
}
