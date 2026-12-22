import { useState } from 'react'
import { DateTile } from '@/components/date-tile.tsx'
import { Button } from '@/components/ui/button.tsx'
import { isMandatory, type CalendarEvent } from '@/data/calendar.ts'
import { dateTile } from '@/data/calendar-filters.ts'
import { shortDate, typeLabel } from '@/data/rider-dashboard.ts'

/** Races she is not signed up for yet, collapsed until she opens them. */
export function OtherRaces({
  races,
  onSignUp,
  pending,
}: {
  races: CalendarEvent[]
  onSignUp: (event: CalendarEvent) => void
  pending: boolean
}) {
  const [open, setOpen] = useState(false)
  if (races.length === 0) return null
  const count = `${String(races.length)} other ${races.length === 1 ? 'race' : 'races'}`

  return (
    <section aria-label="Other Races" className="rounded-[22px] border bg-card p-2 shadow-card">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => {
          setOpen(!open)
        }}
        className="min-h-11 w-full rounded-2xl px-4 py-2 text-left text-sm font-medium text-secondary-foreground outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        {open ? 'Hide' : 'Show'} {count} you could join
      </button>
      {open && (
        <ul className="space-y-2 px-4 pt-2 pb-3">
          {races.map((race) => {
            const mandatory = isMandatory(race)
            return (
              <li key={race.id} className="flex items-center gap-3">
                <DateTile
                  day={shortDate(race.startDate, race.startDate)}
                  weekday={dateTile(race.startDate, race.endDate).weekday}
                  mandatory={mandatory}
                  compact
                />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold break-words">
                    {race.title}
                    <span className="sr-only">, {shortDate(race.startDate, race.endDate)}</span>
                  </p>
                  <p className="text-[13px] text-muted-foreground">
                    {mandatory && (
                      <>
                        <span className="font-semibold text-mandatory">Mandatory</span>
                        {' · '}
                      </>
                    )}
                    {typeLabel(race)}
                  </p>
                </div>
                <Button
                  variant="secondary"
                  className="h-11"
                  disabled={pending}
                  onClick={() => {
                    onSignUp(race)
                  }}
                >
                  Sign Up <span className="sr-only">for {race.title}</span>
                </Button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
