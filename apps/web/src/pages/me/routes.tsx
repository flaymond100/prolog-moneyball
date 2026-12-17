import { getRouteApi } from '@tanstack/react-router'
import { RiderEventPage } from '@/pages/me/event.tsx'

// Rider portal routes with params (TODO 13.5).

const eventRoute = getRouteApi('/app/me/calendar/$eventId')

export function RiderEventRoute() {
  const { eventId } = eventRoute.useParams()
  return <RiderEventPage eventId={eventId} />
}
