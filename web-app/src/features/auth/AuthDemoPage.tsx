/**
 * `/auth-demo`: DOM port of `app/(main)/(demos)/auth-demo.tsx`.
 *
 * Wraps the authenticated diagnostics view in `AuthWrapper`: when signed out,
 * shows `AuthFlow`; when signed in, shows the Auth state monitor, Protected
 * content, User details, and How it works sections.
 */
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useAuth } from '@/client/features/auth/hooks/useAuth'
import { getAuthProvider, type AuthProviderName } from '@/client/features/auth/provider'
import { useAuthStore, type AuthState } from '@/client/features/auth/stores/authStore'

import {
  Button,
  cx,
  Icon,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
  Page,
  Text,
  type IconName,
} from '@mrmeg/web-ui'

import styles from './AuthDemoPage.module.css'
import { AuthFlow } from './AuthFlow'
import { AuthWrapper } from './AuthWrapper'

const PROVIDER_LABELS: Record<AuthProviderName, string> = {
  clerk: 'Clerk',
  cognito: 'Cognito',
}

const EXAMPLE_CODE = `<AuthWrapper>
  <ProtectedContent />
</AuthWrapper>`

function AuthStateBadge({ state }: { state: AuthState }) {
  const { t } = useTranslation()
  const config: Record<AuthState, { icon: IconName; className: string; label: string }> = {
    loading: {
      icon: 'loader',
      className: styles.badgeLoading,
      label: t('web.auth.demo.states.loading'),
    },
    authenticated: {
      icon: 'shield',
      className: styles.badgeAuthenticated,
      label: t('web.auth.demo.states.authenticated'),
    },
    unauthenticated: {
      icon: 'shield-off',
      className: styles.badgeUnauthenticated,
      label: t('web.auth.demo.states.unauthenticated'),
    },
  }

  const { icon, className, label } = config[state]
  return (
    <span className={cx(styles.badge, className)} data-testid="auth-state-badge">
      <Icon name={icon} size={16} />
      <span>{label}</span>
    </span>
  )
}

function ProtectedSection() {
  const { t } = useTranslation()
  return (
    <ItemGroup
      title={t('web.auth.demo.protectedTitle')}
      footer={t('web.auth.demo.protectedDescription')}
      data-testid="auth-demo-protected"
    >
      <Item>
        <ItemMedia>
          <Icon name="circle-check-big" size={20} className={styles.successIcon} />
        </ItemMedia>
        <ItemContent>
          <ItemTitle className={styles.successTitle}>{t('web.auth.demo.accessGrantedTitle')}</ItemTitle>
          <ItemDescription>{t('web.auth.demo.accessGrantedDescription')}</ItemDescription>
        </ItemContent>
      </Item>
    </ItemGroup>
  )
}

function UserInfoSection() {
  const { t } = useTranslation()
  const user = useAuthStore(store => store.user)
  const { signOut } = useAuth()
  const provider = getAuthProvider()
  const [signingOut, setSigningOut] = useState(false)

  if (!user) return null

  const handleSignOut = async () => {
    setSigningOut(true)
    try {
      await signOut()
    } finally {
      setSigningOut(false)
    }
  }

  return (
    <div className={styles.section} data-testid="auth-demo-user">
      <ItemGroup
        title={t('web.auth.demo.userDetailsTitle')}
        footer={
          provider
            ? t('web.auth.demo.userDetailsWithProvider', { provider: PROVIDER_LABELS[provider] })
            : t('web.auth.demo.userDetailsDefault')
        }
      >
        <Item>
          <ItemContent>
            <ItemTitle>{t('web.auth.demo.userId')}</ItemTitle>
            <Text as="span" family="mono" size="sm" tone="dim" className={styles.infoValue}>
              {user.userId}
            </Text>
          </ItemContent>
        </Item>

        <Item>
          <ItemContent>
            <ItemTitle>{t('web.auth.demo.username')}</ItemTitle>
            <Text as="span" family="mono" size="sm" tone="dim" className={styles.infoValue}>
              {user.username}
            </Text>
          </ItemContent>
        </Item>

        {Boolean(user.email) && (
          <Item>
            <ItemContent>
              <ItemTitle>{t('web.auth.demo.email')}</ItemTitle>
              <Text as="span" family="mono" size="sm" tone="dim" className={styles.infoValue}>
                {user.email}
              </Text>
            </ItemContent>
          </Item>
        )}
      </ItemGroup>

      <Button
        preset="destructive"
        leftIcon="log-out"
        fullWidth
        disabled={signingOut}
        onClick={() => void handleSignOut()}
        data-testid="auth-demo-sign-out"
      >
        {signingOut ? t('web.auth.demo.signingOut') : t('web.auth.demo.signOut')}
      </Button>
    </div>
  )
}

function AuthStateMonitor() {
  const { t } = useTranslation()
  const state = useAuthStore(store => store.state)
  const pendingVerificationEmail = useAuthStore(store => store.pendingVerificationEmail)
  const error = useAuthStore(store => store.error)
  const { checkAuthState } = useAuth()
  const [refreshing, setRefreshing] = useState(false)
  const stateHistoryId = useRef(0)
  const [stateHistory, setStateHistory] = useState<Array<{ id: string; state: AuthState; timestamp: string }>>([])

  useEffect(() => {
    setStateHistory(prev => [
      ...prev.slice(-4),
      {
        id: `${state}-${stateHistoryId.current++}`,
        state,
        timestamp: new Date().toLocaleTimeString(),
      },
    ])
  }, [state])

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await checkAuthState()
    } finally {
      setRefreshing(false)
    }
  }

  return (
    <div className={styles.section} data-testid="auth-demo-monitor">
      <ItemGroup
        title={t('web.auth.demo.monitorTitle')}
        footer={t('web.auth.demo.monitorDescription')}
      >
        <Item>
          <ItemContent>
            <ItemTitle>{t('web.auth.demo.currentState')}</ItemTitle>
          </ItemContent>
          <ItemActions>
            <AuthStateBadge state={state} />
          </ItemActions>
        </Item>

        {Boolean(pendingVerificationEmail) && (
          <Item>
            <ItemMedia>
              <Icon name="clock" size={20} className={styles.warningIcon} />
            </ItemMedia>
            <ItemContent>
              <ItemTitle className={styles.warningTitle}>{t('web.auth.demo.pendingVerification')}</ItemTitle>
              <ItemDescription>{pendingVerificationEmail}</ItemDescription>
            </ItemContent>
          </Item>
        )}

        {Boolean(error) && (
          <Item>
            <ItemMedia>
              <Icon name="circle-x" size={20} className={styles.destructiveIcon} />
            </ItemMedia>
            <ItemContent>
              <ItemTitle className={styles.destructiveTitle}>{t('web.auth.demo.error')}</ItemTitle>
              <ItemDescription>{error}</ItemDescription>
            </ItemContent>
          </Item>
        )}
      </ItemGroup>

      <ItemGroup
        title={t('web.auth.demo.stateHistoryTitle')}
        footer={stateHistory.length === 0 ? t('web.auth.demo.stateHistoryEmpty') : undefined}
      >
        {stateHistory.map(entry => (
          <Item key={entry.id}>
            <ItemContent>
              <Text as="span" family="mono" size="xs" tone="dim">
                {entry.timestamp}
              </Text>
            </ItemContent>
            <ItemActions>
              <Text as="span" family="mono" size="sm">
                {entry.state}
              </Text>
            </ItemActions>
          </Item>
        ))}
      </ItemGroup>

      <Button
        preset="outline"
        leftIcon="refresh-cw"
        fullWidth
        disabled={refreshing}
        onClick={() => void handleRefresh()}
        data-testid="auth-demo-refresh"
      >
        {refreshing ? t('web.auth.demo.refreshingState') : t('web.auth.demo.refreshState')}
      </Button>
    </div>
  )
}

function HowItWorksSection() {
  const { t } = useTranslation()
  const provider = getAuthProvider()
  const providerTitle = provider
    ? t(`web.auth.demo.providerLayers.${provider}`)
    : t('web.auth.demo.providerFallback')

  return (
    <div className={styles.section} data-testid="auth-demo-how-it-works">
      <ItemGroup title={t('web.auth.demo.howItWorksTitle')}>
        <Item>
          <ItemContent>
            <ItemTitle>{t('web.auth.demo.wrapperTitle')}</ItemTitle>
            <ItemDescription>{t('web.auth.demo.wrapperDescription')}</ItemDescription>
          </ItemContent>
        </Item>
        <Item>
          <ItemContent>
            <ItemTitle>{t('web.auth.demo.storeTitle')}</ItemTitle>
            <ItemDescription>{t('web.auth.demo.storeDescription')}</ItemDescription>
          </ItemContent>
        </Item>
        <Item>
          <ItemContent>
            <ItemTitle>{providerTitle}</ItemTitle>
            <ItemDescription>{t('web.auth.demo.providerDescription')}</ItemDescription>
          </ItemContent>
        </Item>
      </ItemGroup>

      <pre className={styles.codeBlock}>
        <code>{EXAMPLE_CODE}</code>
      </pre>
    </div>
  )
}

export function AuthDemoPage() {
  const { t } = useTranslation()
  return (
    <Page width="narrow" data-testid="auth-demo-page">
      <h1 className="visually-hidden">{t('web.auth.demo.title')}</h1>
      <AuthWrapper fallback={<AuthFlow />}>
        <AuthStateMonitor />
        <ProtectedSection />
        <UserInfoSection />
        <HowItWorksSection />
      </AuthWrapper>
    </Page>
  )
}
