import { getRouteApi } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { useRole } from '@/data/role-store.ts'
import { KitPage } from '@/pages/kit.tsx'
import { KitOrderPage } from '@/pages/kit/order.tsx'

// Kit orders are for the coach only (KB §5); the database gives other roles no rows.

const orderRoute = getRouteApi('/app/kit/orders/$participantId')

function CoachOnly({ children }: { children: ReactNode }) {
  return useRole() === 'coach' ? (
    children
  ) : (
    <section aria-labelledby="page-title" className="space-y-2">
      <h1 id="page-title" className="text-2xl font-semibold">
        Kit
      </h1>
      <p className="text-sm text-muted-foreground">Only the coach can see kit orders.</p>
    </section>
  )
}

export function KitRoute() {
  return (
    <CoachOnly>
      <KitPage />
    </CoachOnly>
  )
}

export function KitOrderRoute() {
  const { participantId } = orderRoute.useParams()
  return (
    <CoachOnly>
      <KitOrderPage key={participantId} participantId={participantId} />
    </CoachOnly>
  )
}
