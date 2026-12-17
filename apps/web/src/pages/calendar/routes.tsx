import { getRouteApi } from '@tanstack/react-router'
import { useRole } from '@/data/role-store.ts'
import { CalendarPage } from '@/pages/calendar.tsx'
import { EventPage } from '@/pages/calendar/event.tsx'
import { EventFormPage } from '@/pages/calendar/event-form.tsx'

// Staff calendar routes (TODO 13.3): the coach edits, other staff read.

const eventRoute = getRouteApi('/app/calendar/$eventId')
const editRoute = getRouteApi('/app/calendar/$eventId/edit')

export function CalendarRoute() {
  return <CalendarPage canEdit={useRole() === 'coach'} />
}

export function EventRoute() {
  const { eventId } = eventRoute.useParams()
  return <EventPage eventId={eventId} canEdit={useRole() === 'coach'} />
}

export function NewEventRoute() {
  return <EventFormPage canEdit={useRole() === 'coach'} />
}

export function EditEventRoute() {
  const { eventId } = editRoute.useParams()
  return <EventFormPage eventId={eventId} canEdit={useRole() === 'coach'} />
}
