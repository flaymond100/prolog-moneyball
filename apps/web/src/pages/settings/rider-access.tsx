import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button.tsx'
import { useChangeRiderAccess, useRiderAccess, type RiderAccessRow } from '@/data/rider-access.ts'
import { formatDateTime } from '@/lib/format.ts'
import { supabase } from '@/lib/supabase.ts'
import { Panel } from '@/pages/rider/panels.tsx'

// Settings → Rider Access (TODO 13.1, KB §12). Coach only: the page shows it
// to the coach, and the database and the Edge Function refuse anyone else.

const control =
  'h-8 w-full min-w-48 rounded-md border bg-transparent px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50'

function appUrl() {
  return `${window.location.origin}${import.meta.env.BASE_URL}`
}

export function RiderAccessSection() {
  const live = supabase !== null
  const { data: rows = [], isPending, error } = useRiderAccess(live)
  const change = useChangeRiderAccess()
  const [emails, setEmails] = useState<Record<string, string>>({})
  const [message, setMessage] = useState<string | null>(null)

  function create(e: FormEvent, row: RiderAccessRow) {
    e.preventDefault()
    const email = (emails[row.athleteId] ?? '').trim()
    setMessage(null)
    change.mutate(
      { action: 'create', athleteId: row.athleteId, email },
      {
        onSuccess: () => {
          setEmails((m) => ({ ...m, [row.athleteId]: '' }))
          setMessage(
            `Account created for ${row.name}. Ask her to open ${appUrl()} and request a sign-in link with ${email.toLowerCase()}.`,
          )
        },
      },
    )
  }

  function remove(row: RiderAccessRow) {
    const sure = window.confirm(
      `Remove ${row.name}'s access? She will no longer be able to sign in. You can create a new account later.`,
    )
    if (!sure) return
    setMessage(null)
    change.mutate(
      { action: 'remove', athleteId: row.athleteId },
      {
        onSuccess: () => {
          setMessage(`${row.name} can no longer sign in.`)
        },
      },
    )
  }

  return (
    <Panel title="Rider Access">
      <p className="mb-3 text-sm text-muted-foreground">
        Riders sign in to the team calendar and their own profile only; they never see ratings,
        tests, training data or notes. Create an account with the rider&apos;s email, then ask her
        to request a sign-in link on the sign-in page.
      </p>

      {!live && (
        <p className="text-sm text-muted-foreground">Rider access needs the live database.</p>
      )}
      {live && isPending && (
        <p role="status" className="text-sm text-muted-foreground">
          Loading riders…
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          Rider access could not be loaded: {error.message}
        </p>
      )}

      {message && (
        <p role="status" className="mb-3 rounded-md bg-muted px-3 py-2 text-sm">
          {message}
        </p>
      )}
      {change.error && (
        <p role="alert" className="mb-3 text-sm text-destructive">
          {change.error.message}
        </p>
      )}

      {rows.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-muted-foreground">
                <th className="py-1 pr-3 font-normal">Rider</th>
                <th className="py-1 pr-3 font-normal">Account</th>
                <th className="py-1 pr-3 font-normal">Last Sign-In</th>
                <th className="py-1 font-normal">
                  <span className="sr-only">Action</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.athleteId} className="border-t align-middle">
                  <td className="py-1.5 pr-3">
                    {row.name}
                    {!row.active && <span className="text-muted-foreground"> (inactive)</span>}
                  </td>
                  {row.email ? (
                    <>
                      <td className="py-1.5 pr-3">{row.email}</td>
                      <td className="py-1.5 pr-3 tabular-nums">
                        {row.lastSignInAt ? formatDateTime(row.lastSignInAt) : 'Never'}
                      </td>
                      <td className="py-1.5 text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={change.isPending}
                          onClick={() => {
                            remove(row)
                          }}
                        >
                          Remove Access
                        </Button>
                      </td>
                    </>
                  ) : (
                    <td colSpan={3} className="py-1.5">
                      <form
                        className="flex items-center gap-2"
                        aria-label={`Create account for ${row.name}`}
                        onSubmit={(e) => {
                          create(e, row)
                        }}
                      >
                        <input
                          type="email"
                          required
                          placeholder="Rider's email"
                          aria-label={`Email for ${row.name}`}
                          value={emails[row.athleteId] ?? ''}
                          onChange={(e) => {
                            setEmails((m) => ({ ...m, [row.athleteId]: e.target.value }))
                          }}
                          className={control}
                        />
                        <Button size="sm" type="submit" disabled={change.isPending}>
                          Create Account
                        </Button>
                      </form>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  )
}
