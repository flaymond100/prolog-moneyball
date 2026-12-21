// Mailer on Resend's batch API (TODO 13.9). The API key lives only in the
// Edge Function secret RESEND_API_KEY; each email has one recipient, so
// addresses are never shared.

import type { Mailer, OutgoingEmail, SendResult } from './event-emails.ts'

export const EMAIL_FROM = 'PROLOG Cycling Team <no-reply@prolog-cycling.com>'

type Fetch = (input: string, init: RequestInit) => Promise<Response>

export class ResendMailer implements Mailer {
  constructor(
    private readonly apiKey: string,
    private readonly fetchFn: Fetch = (input, init) => fetch(input, init),
    private readonly from: string = EMAIL_FROM,
  ) {}

  async sendBatch(emails: OutgoingEmail[], idempotencyKey: string): Promise<SendResult> {
    const response = await this.fetchFn('https://api.resend.com/emails/batch', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${this.apiKey}`,
        'content-type': 'application/json',
        'idempotency-key': idempotencyKey,
      },
      body: JSON.stringify(
        emails.map((e) => ({
          from: this.from,
          to: [e.to],
          subject: e.subject,
          html: e.html,
          text: e.text,
        })),
      ),
    })
    if (response.ok) return { ok: true }
    const body: unknown = await response.json().catch(() => null)
    const message =
      typeof body === 'object' &&
      body !== null &&
      'message' in body &&
      typeof body.message === 'string'
        ? body.message
        : response.statusText
    return { ok: false, status: response.status, message }
  }
}
