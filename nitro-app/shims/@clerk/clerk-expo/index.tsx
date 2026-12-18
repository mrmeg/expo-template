/**
 * `@clerk/clerk-expo` has no NitroUI build (it needs Expo's secure store, web
 * browser and auth session modules). With `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY`
 * set, the template's Clerk client finds no instance here and the app
 * continues signed out, as it does when Clerk fails to load.
 */
import type { ReactNode } from 'react'

export function ClerkProvider({ children }: { children?: ReactNode; [prop: string]: unknown }): ReactNode {
  return children
}

export function getClerkInstance(): undefined {
  return undefined
}

export function useClerk(): { loaded: boolean; session: null; user: null } {
  return { loaded: false, session: null, user: null }
}

export function useAuth(): { isLoaded: boolean; isSignedIn: boolean } {
  return { isLoaded: true, isSignedIn: false }
}
