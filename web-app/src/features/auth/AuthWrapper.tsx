/**
 * DOM counterpart of Expo's `client/features/auth/components/AuthWrapper.tsx`.
 *
 * Checks auth state on mount, renders a loading state before hydration / while
 * the initial session check is in flight, renders `fallback` (or `AuthFlow`)
 * when unauthenticated, and renders `children` when authenticated.
 *
 * Keeps the last settled view during transient `loading` states triggered by
 * sign-in steps so an in-progress form is not unmounted mid-submission.
 */
import { useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { useAuth } from '@/client/features/auth/hooks/useAuth'
import { useAuthStore, type AuthState } from '@/client/features/auth/stores/authStore'
import { useHydrated } from '@mrmeg/expo-ui/hooks'

import { Page, Spinner } from '@mrmeg/web-ui'

import { AuthFlow } from './AuthFlow'
import styles from './AuthWrapper.module.css'

export interface AuthWrapperProps {
  children: ReactNode
  /** Rendered when unauthenticated. Defaults to `AuthFlow`. */
  fallback?: ReactNode
  /** Show loading indicator while checking initial auth state. */
  showLoading?: boolean
}

type SettledState = Exclude<AuthState, 'loading'>

export function AuthWrapper({ children, fallback, showLoading = true }: AuthWrapperProps) {
  const { t } = useTranslation()
  const hydrated = useHydrated()
  const state = useAuthStore(store => store.state)
  const { checkAuthState } = useAuth()
  const [settled, setSettled] = useState<SettledState | null>(null)

  if (state !== 'loading' && state !== settled) {
    setSettled(state)
  }

  useEffect(() => {
    void checkAuthState()
  }, [checkAuthState])

  const effectiveState: AuthState = !hydrated ? 'loading' : state === 'loading' ? (settled ?? 'loading') : state

  if (effectiveState === 'loading' && showLoading) {
    return (
      <div className={styles.loading} role="status" data-testid="auth-wrapper-loading">
        <Spinner size={28} label={t('web.auth.demo.loading')} className={styles.spinner} />
      </div>
    )
  }

  if (effectiveState !== 'authenticated') {
    return (
      <>
        {fallback ?? (
          <Page width="narrow">
            <AuthFlow />
          </Page>
        )}
      </>
    )
  }

  return <>{children}</>
}
