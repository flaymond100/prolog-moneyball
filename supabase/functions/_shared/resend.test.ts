import { describe, expect, it } from 'vitest'
import { EMAIL_FROM, ResendMailer } from './resend.ts'

const EMAIL = { to: 'anna@test.local', subject: 'New race', html: '<p>Hi</p>', text: 'Hi' }

describe('ResendMailer', () => {
  it('posts one email per recipient to the batch API with the key and idempotency key', async () => {
    const calls: { url: string; init: RequestInit }[] = []
    const mailer = new ResendMailer('re_test', (url, init) => {
      calls.push({ url, init })
      return Promise.resolve(Response.json({ data: [{ id: '1' }] }))
    })
    expect(await mailer.sendBatch([EMAIL], 'event-e1-7-0')).toEqual({ ok: true })
    expect(calls[0]?.url).toBe('https://api.resend.com/emails/batch')
    expect(calls[0]?.init.headers).toMatchObject({
      authorization: 'Bearer re_test',
      'idempotency-key': 'event-e1-7-0',
    })
    expect(JSON.parse(calls[0]?.init.body as string)).toEqual([
      {
        from: EMAIL_FROM,
        to: ['anna@test.local'],
        subject: 'New race',
        html: '<p>Hi</p>',
        text: 'Hi',
      },
    ])
  })

  it('reports Resend’s error message', async () => {
    const mailer = new ResendMailer('re_test', () =>
      Promise.resolve(
        Response.json(
          { name: 'daily_quota_exceeded', message: 'Daily quota exceeded' },
          { status: 429 },
        ),
      ),
    )
    expect(await mailer.sendBatch([EMAIL], 'k')).toEqual({
      ok: false,
      status: 429,
      message: 'Daily quota exceeded',
    })
  })

  it('falls back to the status text when the body is not JSON', async () => {
    const mailer = new ResendMailer('re_test', () =>
      Promise.resolve(new Response('oops', { status: 500, statusText: 'Internal Server Error' })),
    )
    expect(await mailer.sendBatch([EMAIL], 'k')).toEqual({
      ok: false,
      status: 500,
      message: 'Internal Server Error',
    })
  })
})
