import { useSyncExternalStore } from 'react'

// Glass (frosted, translucent panels over a backdrop with the PROLOG mark,
// index.css) is always on (agreed with Kosta, 18 December 2026); the top bar
// switches light and dark, dark by default. index.html applies the saved mode
// and the `glass` class before React mounts.

export type Mode = 'light' | 'dark'

/** Values "dark-glass" and "light-glass", from when glass could be turned off; any "light…" is light. */
const KEY = 'prolog.theme.v2'
const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function currentMode(): Mode {
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light'
}

export function useMode(): Mode {
  return useSyncExternalStore(subscribe, currentMode)
}

/** Dark styles, charts and diagrams follow the mode. */
export function useDarkTheme() {
  return useMode() === 'dark'
}

/** The Dark Mode button: light ↔ dark. */
export function toggleTheme() {
  const dark = document.documentElement.classList.toggle('dark')
  try {
    localStorage.setItem(KEY, dark ? 'dark-glass' : 'light-glass')
  } catch {
    // Keep the new mode for this visit if storage is unavailable.
  }
  for (const listener of listeners) listener()
}
