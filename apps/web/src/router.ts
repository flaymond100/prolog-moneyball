import {
  createHashHistory,
  createRootRoute,
  createRoute,
  createRouter,
  lazyRouteComponent,
  Outlet,
  redirect,
} from '@tanstack/react-router'
import { AuthGate } from '@/auth/auth-gate.tsx'
import { RouteError } from '@/components/view-state.tsx'
import { parseCalendarSearch } from '@/data/calendar-filters.ts'
import {
  CalendarRoute,
  EditEventRoute,
  EventRoute,
  NewEventRoute,
} from '@/pages/calendar/routes.tsx'
import { ComparePage } from '@/pages/compare.tsx'
import { RiderDashboardPage } from '@/pages/me/dashboard.tsx'
import { MyKitPage } from '@/pages/me/kit.tsx'
import { MyProfilePage } from '@/pages/me/profile.tsx'
import {
  RiderCalendarRoute,
  RiderEditEventRoute,
  RiderEventRoute,
  RiderNewEventRoute,
} from '@/pages/me/routes.tsx'
import { FormPage } from '@/pages/form.tsx'
import { GuidePage } from '@/pages/guide.tsx'
import { KitOrderRoute, KitRoute } from '@/pages/kit/routes.tsx'
import { LivePage } from '@/pages/live.tsx'
import { PalettePage } from '@/pages/dev/palette.tsx'
import { NotFoundPage } from '@/pages/not-found.tsx'
import { RiderPage } from '@/pages/rider.tsx'
import { RosterPage } from '@/pages/roster.tsx'
import { ScatterPage } from '@/pages/scatter.tsx'
import { SettingsPage } from '@/pages/settings.tsx'
import { SquadPage } from '@/pages/squad.tsx'
import { TestsPage } from '@/pages/tests.tsx'

// Hash history: GitHub Pages has no server-side rewrites, so every deep link
// (`/#/compare?a=…`) must resolve to index.html and survive a hard refresh.
const rootRoute = createRootRoute({
  component: Outlet,
  notFoundComponent: NotFoundPage,
})

// Staff views share the sidebar shell behind the sign-in gate; dev pages stand alone.
const appRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: 'app',
  component: AuthGate,
})

const indexRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/',
  beforeLoad: () => {
    // eslint-disable-next-line @typescript-eslint/only-throw-error -- TanStack Router redirects by throwing
    throw redirect({ to: '/squad', replace: true })
  },
})

// Stored sync data per athlete, as a check on the nightly sync.
const liveRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/live',
  component: LivePage,
})

const squadRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/squad',
  component: SquadPage,
})

interface CompareSearch {
  a?: string
  b?: string
  c?: string
  d?: string
}

// The selection lives in the URL so a copied link reopens the same comparison.
const compareRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/compare',
  validateSearch: (search: Record<string, unknown>): CompareSearch => ({
    a: typeof search.a === 'string' ? search.a : undefined,
    b: typeof search.b === 'string' ? search.b : undefined,
    c: typeof search.c === 'string' ? search.c : undefined,
    d: typeof search.d === 'string' ? search.d : undefined,
  }),
  component: ComparePage,
})

interface ScatterSearch {
  x?: string
  y?: string
}

const scatterRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/scatter',
  validateSearch: (search: Record<string, unknown>): ScatterSearch => ({
    x: typeof search.x === 'string' ? search.x : undefined,
    y: typeof search.y === 'string' ? search.y : undefined,
  }),
  component: ScatterPage,
})

const formRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/form',
  component: FormPage,
})

const testsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/tests',
  component: TestsPage,
})

// Team calendar (TODO 13.3, KB §12). Not in the public demo yet. The tab, year
// and filters live in the URL, so a reload, Back and an open event keep them.
const calendarRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/calendar',
  validateSearch: parseCalendarSearch,
  beforeLoad: () => {
    notInDemo()
  },
  component: CalendarRoute,
})

const newEventRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/calendar/new',
  beforeLoad: () => {
    notInDemo()
  },
  component: NewEventRoute,
})

// An event opens as a panel over the calendar, which stays in place beneath.
const eventRoute = createRoute({
  getParentRoute: () => calendarRoute,
  path: '$eventId',
  beforeLoad: () => {
    notInDemo()
  },
  component: EventRoute,
})

const editEventRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/calendar/$eventId/edit',
  beforeLoad: () => {
    notInDemo()
  },
  component: EditEventRoute,
})

// Kit orders for the coach (TODO 15.2, KB §12). Not in the public demo.
const kitRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/kit',
  beforeLoad: () => {
    notInDemo()
  },
  component: KitRoute,
})

const kitOrderRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/kit/orders/$participantId',
  beforeLoad: () => {
    notInDemo()
  },
  component: KitOrderRoute,
})

// The rider portal (TODO 13.5, KB §12). AuthGate shows these to riders only
// and sends riders anywhere else back here, to her dashboard (13.12).
const meRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/me',
  component: RiderDashboardPage,
})

const meCalendarRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/me/calendar',
  validateSearch: parseCalendarSearch,
  component: RiderCalendarRoute,
})

const meEventRoute = createRoute({
  getParentRoute: () => meCalendarRoute,
  path: '$eventId',
  component: RiderEventRoute,
})

// A rider proposes and edits her own athlete events (TODO 13.8).
const meNewEventRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/me/calendar/new',
  component: RiderNewEventRoute,
})

const meEditEventRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/me/calendar/$eventId/edit',
  component: RiderEditEventRoute,
})

// Her kit order (TODO 15.1). Not in the public demo.
const meKitRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/me/kit',
  beforeLoad: () => {
    notInDemo()
  },
  component: MyKitPage,
})

const meProfileRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/me/profile',
  component: MyProfilePage,
})

const settingsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/settings',
  component: SettingsPage,
})

// Signed riders with their reported numbers, until they sync from intervals.icu.
const rosterRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/roster',
  component: RosterPage,
})

// The public demo (VITE_DEMO=1) leaves out the Metrics Guide: its link is hidden
// and its path goes to Squad.
const IS_DEMO = import.meta.env.VITE_DEMO === '1'

function notInDemo() {
  if (IS_DEMO) {
    // eslint-disable-next-line @typescript-eslint/only-throw-error -- TanStack Router redirects by throwing
    throw redirect({ to: '/squad', replace: true })
  }
}

// What each metric means and how it is calculated (KB §6–10).
const guideRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/guide',
  beforeLoad: notInDemo,
  component: GuidePage,
})

// The metrics documentation (docs/metrics/*.md). Loaded on first visit, as the
// Markdown, KaTeX and Mermaid code is only needed here.
const DocsPage = lazyRouteComponent(() => import('@/pages/docs.tsx'), 'DocsPage')

const docsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/docs',
  component: DocsPage,
})

const docsPageRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/docs/$page',
  component: DocsPage,
})

const riderRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/riders/$riderId',
  component: RiderPage,
})

const paletteRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/dev/palette',
  component: PalettePage,
})

const routeTree = rootRoute.addChildren([
  appRoute.addChildren([
    indexRoute,
    squadRoute,
    riderRoute,
    formRoute,
    compareRoute,
    scatterRoute,
    testsRoute,
    calendarRoute.addChildren([eventRoute]),
    newEventRoute,
    editEventRoute,
    kitRoute,
    kitOrderRoute,
    settingsRoute,
    rosterRoute,
    liveRoute,
    guideRoute,
    docsRoute,
    docsPageRoute,
    meRoute,
    meCalendarRoute.addChildren([meEventRoute]),
    meNewEventRoute,
    meEditEventRoute,
    meKitRoute,
    meProfileRoute,
  ]),
  paletteRoute,
])

export function createAppRouter() {
  // A view that fails to render shows an error card; the sidebar stays (TODO 4.3).
  return createRouter({
    routeTree,
    history: createHashHistory(),
    defaultErrorComponent: RouteError,
  })
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createAppRouter>
  }
}
