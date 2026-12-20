/**
 * The Profile page: the Expo app's Profile tab (`app/(main)/(tabs)/profile.tsx`
 * behind its `AuthGate`), for the DOM.
 *
 *  - Sign-in not configured (no provider in the env): the account as the
 *    Expo gate lets it through then (`AccountView`).
 *  - Session unknown: neutral skeleton until hydrated and settled.
 *  - Signed out: vertically centered sign-in flow (`~/features/auth`), 400px
 *    content column matching Expo's `AuthScreen`.
 *  - Signed in: the account (`AccountView`).
 */
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { getAuthProvider } from '@/client/features/auth/provider'
import { useAuthStore, type AuthState } from '@/client/features/auth/stores/authStore'
import { useHydrateProfile } from '@/client/features/profile/profileStore'
import { useHydrated } from '@mrmeg/expo-ui/hooks'

import { AuthFlow } from '~/features/auth/AuthFlow'
import { Skeleton } from '@mrmeg/web-ui'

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
      <div className={styles.authWrap}>
        <AuthFlow />
      </div>
    )
  }
  return <AccountView />
}

/** Neither the form nor the account: a title and a few rows, which both views open with. */
function ProfileSkeleton() {
  const { t } = useTranslation()
  return (
    <div className={styles.screen}>
      <div className={styles.skeleton} role="status" aria-label={t('web.profile.loading')} data-testid="profile-loading">
        <Skeleton width="40%" height={32} />
        <div className={styles.skeletonRows}>
          <Skeleton height={44} />
          <Skeleton height={44} />
          <Skeleton height={44} />
        </div>
      </div>
    </div>
  )
}
