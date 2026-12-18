import { Link } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { useAuth } from '@/auth/auth-context.ts'
import { Button } from '@/components/ui/button.tsx'
import { EventList } from '@/pages/calendar.tsx'

// The rider's calendar (TODO 13.5): the team's events, hers marked Going,
// and the events riders propose themselves (13.8).

export function RiderCalendarPage() {
  const { state } = useAuth()
  const athleteId = state.status === 'rider' ? state.athleteId : undefined
  return (
    <section aria-labelledby="page-title" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 id="page-title" className="text-2xl font-semibold">
            Calendar
          </h1>
          <p className="text-sm text-muted-foreground">
            Team events, the mandatory ones highlighted, and events riders organise. Open one for
            the details and to sign up.
          </p>
        </div>
        <Button asChild>
          <Link to="/me/calendar/new">
            <Plus aria-hidden="true" />
            Propose Event
          </Link>
        </Button>
      </div>
      <EventList
        eventHref={(id) => ({ to: '/me/calendar/$eventId', params: { eventId: id } })}
        ownAthleteId={athleteId}
      />
    </section>
  )
}
