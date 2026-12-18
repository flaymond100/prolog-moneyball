import { createContext, useContext } from 'react'

// Whether a page renders inside the event panel (event-drawer.tsx).
export const InEventDrawer = createContext(false)

/** True inside the event panel: the page leaves out its "← Calendar" link. */
export function useInEventDrawer() {
  return useContext(InEventDrawer)
}
