/**
 * The Profile page: the Expo app's Profile tab (`app/(main)/(tabs)/profile.tsx`
 * behind its `AuthGate`), for the DOM.
 *
 *  - Sign-in not configured (no provider in the env): the account as the
 *    Expo gate lets it through then, signed out, with a row that says what to
 *    set (`AccountView`). The env is the same on the server and in the
 *    browser, so this state is drawn on the server and hydrates unchanged.
 *  - Session unknown: the server and the hydration pass cannot see the
 *    session (it lives in the browser, `src/app/auth.ts`), so they draw a
 *    neutral skeleton, never the sign-in form that a signed-in visitor would
 *    see flash away.
 *  - Signed out: the sign-in flow (`~/features/auth`).
 *  - Signed in: the account (`AccountView`).
 *
 * The profile store reads this device's preferences once the page has
 * hydrated (`useHydrateProfile`), here at the top so the read is done by the
 * time the session is.
 *
 * The auth store goes back to `loading` whenever it re-reads the session (on
 * every sign-in step that succeeds, on sign out). The Expo gate shows a
 * spinner then, which unmounts the sign-in flow mid-step; this page keeps the
 * last settled view on screen instead, so the form's pending button carries
 * the wait and a flow that continues after the re-read (a sign-up that needs
 * a code next) keeps its state.
 */
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { getAuthProvider } from '@/client/features/auth/provider'
import { useAuthStore, type AuthState } from '@/client/features/auth/stores/authStore'
import { useHydrateProfile } from '@/client/features/profile/profileStore'
import { useHydrated } from '@mrmeg/expo-ui/hooks'

import { AuthFlow } from '~/features/auth/AuthFlow'
import { Page, Skeleton } from '~/kit'

import { AccountView } from './AccountView'
import styles from './ProfilePage.module.css'

type Settled = Exclude<AuthState, 'loading'>

/** The session as this page draws it: unknown until hydrated and read, then the last settled state. */
function useShownAuthState(): Settled | null {
  const hydrated = useHydrated()
  const state = useAuthStore(s => s.state)
  const [settled, setSettled] = useState<Settled | null>(null)
  if (state !== 'loading' && state !== settled) setSettled(state)
  if (!hydrated) return null
  return state === 'loading' ? settled : state
}

export function ProfilePage() {
  useHydrateProfile()
  if (getAuthProvider() === null) return <AccountView />
  return <SessionPage />
}

function SessionPage() {
  const shown = useShownAuthState()
  if (shown === null) return <ProfileSkeleton />
  if (shown === 'unauthenticated') {
    return (
      <Page width="narrow">
        <AuthFlow />
      </Page>
    )
  }
  return <AccountView />
}

/** Neither the form nor the account: a title and a few rows, which both views open with. */
function ProfileSkeleton() {
  const { t } = useTranslation()
  return (
    <Page>
      <div className={styles.skeleton} role="status" aria-label={t('web.profile.loading')} data-testid="profile-loading">
        <Skeleton width="40%" height={32} />
        <div className={styles.skeletonRows}>
          <Skeleton height={44} />
          <Skeleton height={44} />
          <Skeleton height={44} />
        </div>
      </div>
    </Page>
  )
}
