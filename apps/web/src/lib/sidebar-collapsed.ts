import { useState } from 'react'

// Whether the left menu is collapsed to icons, shared by the staff app and the
// rider portal. A per-browser convenience; storage may be unavailable.
const COLLAPSED_KEY = 'prolog-moneyball-sidebar-collapsed'

function loadCollapsed(): boolean {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === '1'
  } catch {
    return false
  }
}

function storeCollapsed(collapsed: boolean) {
  try {
    localStorage.setItem(COLLAPSED_KEY, collapsed ? '1' : '0')
  } catch {
    // Not remembered; the menu still works for this visit.
  }
}

/** The menu's collapsed state and a toggle that remembers it. */
export function useSidebarCollapsed(): [boolean, () => void] {
  const [collapsed, setCollapsed] = useState(loadCollapsed)
  function toggle() {
    setCollapsed((c) => {
      storeCollapsed(!c)
      return !c
    })
  }
  return [collapsed, toggle]
}
