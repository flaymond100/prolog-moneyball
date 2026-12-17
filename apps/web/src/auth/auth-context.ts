import { createContext, useContext } from 'react'
import type { StaffRole } from '@/data/role-store.ts'

// Staff and riders sign in with a magic link. A row in `staff` decides a
// staff member's access and role (TODO 4.1); a row in `rider_accounts` makes
// the login a rider's, who sees only the rider portal (TODO 13.1, KB §12).
// Providers live in auth.tsx.

export type AuthState =
  | { status: 'loading' }
  /** A production build without Supabase settings: refuse rather than open up. */
  | { status: 'unconfigured' }
  | { status: 'signed-out' }
  /** Signed in, but neither staff nor a rider. */
  | { status: 'no-access'; email: string | null }
  /** A rider: the rider portal only, never the staff views. */
  | { status: 'rider'; email: string | null; athleteId: string }
  /** `mock`: a dev build without Supabase, on mock data with the role switcher. */
  | { status: 'staff'; email: string | null; role: StaffRole; mock: boolean }
  | { status: 'error'; message: string }

export type SignInResult = { ok: true } | { ok: false; message: string }

export interface Auth {
  state: AuthState
  signIn: (email: string) => Promise<SignInResult>
  signOut: () => Promise<void>
}

export const AuthContext = createContext<Auth | null>(null)

export function useAuth(): Auth {
  const auth = useContext(AuthContext)
  if (!auth) throw new Error('useAuth needs an AuthProvider')
  return auth
}
