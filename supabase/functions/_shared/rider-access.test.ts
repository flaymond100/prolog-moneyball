import { describe, expect, it } from 'vitest'
import { bearerToken, handleRiderAccess, type RiderAccessStore } from './rider-access.ts'

function fakeStore(options: { linkFails?: boolean } = {}) {
  const users = new Map<string, string>([
    ['coach-id', 'coach@test.local'],
    ['viewer-id', 'viewer@test.local'],
  ])
  const roles = new Map([
    ['coach-id', 'coach'],
    ['viewer-id', 'viewer'],
  ])
  const accounts = new Map<string, string>() // athleteId → userId
  const tokens = new Map([
    ['coach-token', 'coach-id'],
    ['viewer-token', 'viewer-id'],
  ])
  const linkedBy: string[] = []
  let next = 1
  const store: RiderAccessStore = {
    userFromToken: (token) => Promise.resolve(tokens.get(token) ?? null),
    staffRole: (userId) => Promise.resolve(roles.get(userId) ?? null),
    athleteExists: (id) => Promise.resolve(id === 'i1' || id === 'i2'),
    accountUserId: (id) => Promise.resolve(accounts.get(id) ?? null),
    createUser: (email) => {
      if ([...users.values()].includes(email)) return Promise.resolve('exists' as const)
      const userId = `user-${String(next++)}`
      users.set(userId, email)
      return Promise.resolve({ userId })
    },
    linkAccount: (userId, athleteId, createdBy) => {
      if (options.linkFails) return Promise.reject(new Error('link failed'))
      accounts.set(athleteId, userId)
      linkedBy.push(createdBy)
      return Promise.resolve()
    },
    deleteUser: (userId) => {
      users.delete(userId)
      for (const [athlete, user] of accounts) if (user === userId) accounts.delete(athlete)
      return Promise.resolve()
    },
  }
  return { store, users, accounts, linkedBy }
}

describe('bearerToken', () => {
  it('reads a bearer token', () => {
    expect(bearerToken('Bearer abc.def')).toBe('abc.def')
    expect(bearerToken('bearer xyz')).toBe('xyz')
  })

  it('refuses anything else', () => {
    expect(bearerToken(null)).toBeNull()
    expect(bearerToken('Basic abc')).toBeNull()
    expect(bearerToken('Bearer ')).toBeNull()
  })
})

describe('handleRiderAccess', () => {
  const create = { action: 'create', athleteId: 'i1', email: ' Rider.One@Example.com ' }

  it('needs a session', async () => {
    const { store } = fakeStore()
    expect(await handleRiderAccess(store, null, create)).toMatchObject({ status: 401 })
    expect(await handleRiderAccess(store, 'stale-token', create)).toMatchObject({ status: 401 })
  })

  it('is for the coach only', async () => {
    const { store, accounts } = fakeStore()
    expect(await handleRiderAccess(store, 'viewer-token', create)).toMatchObject({ status: 403 })
    expect(accounts.size).toBe(0)
  })

  it('refuses a malformed request', async () => {
    const { store } = fakeStore()
    for (const body of [
      null,
      { action: 'create', athleteId: 'i1' },
      { action: 'create', athleteId: 'i1', email: 'not-an-email' },
      { action: 'remove' },
      { action: 'promote', athleteId: 'i1' },
    ]) {
      expect(await handleRiderAccess(store, 'coach-token', body)).toMatchObject({ status: 400 })
    }
  })

  it('refuses an unknown rider', async () => {
    const { store } = fakeStore()
    const result = await handleRiderAccess(store, 'coach-token', { ...create, athleteId: 'nobody' })
    expect(result).toMatchObject({ status: 404 })
  })

  it('creates a login with the email normalised and links it to the rider', async () => {
    const { store, users, accounts, linkedBy } = fakeStore()
    const result = await handleRiderAccess(store, 'coach-token', create)
    expect(result).toEqual({ status: 200, body: { ok: true, userId: 'user-1' } })
    expect(users.get('user-1')).toBe('rider.one@example.com')
    expect(accounts.get('i1')).toBe('user-1')
    expect(linkedBy).toEqual(['coach-id'])
  })

  it('refuses a second account for the same rider', async () => {
    const { store } = fakeStore()
    await handleRiderAccess(store, 'coach-token', create)
    const again = await handleRiderAccess(store, 'coach-token', {
      ...create,
      email: 'other@example.com',
    })
    expect(again).toMatchObject({
      status: 409,
      body: { error: 'This rider already has an account.' },
    })
  })

  it('refuses an email that already has a login, such as a staff member', async () => {
    const { store, accounts } = fakeStore()
    const result = await handleRiderAccess(store, 'coach-token', {
      ...create,
      email: 'viewer@test.local',
    })
    expect(result).toMatchObject({ status: 409 })
    expect(accounts.size).toBe(0)
  })

  it('deletes the new login when linking fails', async () => {
    const { store, users } = fakeStore({ linkFails: true })
    await expect(handleRiderAccess(store, 'coach-token', create)).rejects.toThrow('link failed')
    expect([...users.values()]).not.toContain('rider.one@example.com')
  })

  it('removes a rider login', async () => {
    const { store, users, accounts } = fakeStore()
    await handleRiderAccess(store, 'coach-token', create)
    const result = await handleRiderAccess(store, 'coach-token', {
      action: 'remove',
      athleteId: 'i1',
    })
    expect(result).toEqual({ status: 200, body: { ok: true } })
    expect(accounts.has('i1')).toBe(false)
    expect(users.has('user-1')).toBe(false)
  })

  it('reports a rider with no account to remove', async () => {
    const { store } = fakeStore()
    const result = await handleRiderAccess(store, 'coach-token', {
      action: 'remove',
      athleteId: 'i2',
    })
    expect(result).toMatchObject({ status: 404 })
  })
})
