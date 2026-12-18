/**
 * The signed-in Profile page: the Expo profile tab's account rows, through
 * its shared logic: the auth store and `useAuth` (sign out, delete, social
 * sign-in), `useAccountCapabilities` (which rows this provider and session
 * may offer), and the billing client (`~/features/billing`).
 *
 * Not here yet, because their state lives in `client/features/profile/
 * profileStore.ts`, which imports AsyncStorage and so cannot load on the web:
 * Edit profile (the display name), and the privacy and notification switches.
 *
 * Sign out and Delete account confirm in place: the row turns into the
 * question and its two answers. The Expo app asks in an alert; the web kit has
 * no dialog yet.
 */
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'

import { useAuth } from '@/client/features/auth/hooks/useAuth'
import { isAuthError, type SocialAuthProviderName } from '@/client/features/auth/provider'
import { useAuthStore } from '@/client/features/auth/stores/authStore'
import { useAccountCapabilities } from '@/client/features/profile/useAccountCapabilities'

import { ResetPasswordForm } from '~/features/auth/ResetPasswordForm'
import { BillingSection } from '~/features/billing/BillingSection'
import {
  Button,
  Icon,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
  notify,
  Page,
  PageHeader,
  Spinner,
  Text,
  type IconName,
} from '~/kit'

import styles from './ProfilePage.module.css'
import { useChangePassword } from './useChangePassword'

export function AccountView() {
  const { t } = useTranslation()
  const user = useAuthStore(s => s.user)
  const capabilities = useAccountCapabilities(user?.email)

  return (
    <Page data-testid="profile-account">
      <PageHeader title={t('web.nav.profile')} />

      <div className={styles.identity}>
        <div className={styles.avatar} aria-hidden>
          <Icon name="user" size={32} />
        </div>
        <div className={styles.identityText}>
          <Text semantic="subheading" as="p" truncate>{user?.username || t('web.profile.fallbackName')}</Text>
          {user?.email ? <Text tone="dim" truncate>{user.email}</Text> : null}
        </div>
      </div>

      <BillingSection title={t('web.profile.accountInfo')}>
        <Item>
          <ItemContent><ItemTitle>{t('web.profile.userId')}</ItemTitle></ItemContent>
          <ItemActions>
            <ItemDescription data-testid="profile-user-id">{user?.userId ? `${user.userId.slice(0, 8)}…` : '—'}</ItemDescription>
          </ItemActions>
        </Item>
      </BillingSection>

      {capabilities.canResetPassword && user?.email ? <AccountSettings email={user.email} /> : null}

      {capabilities.socialProviders.length > 0 && <ConnectedAccounts providers={capabilities.socialProviders} />}

      <DangerZone canDeleteAccount={capabilities.canDeleteAccount} />
    </Page>
  )
}

function AccountSettings({ email }: { email: string }) {
  const { t } = useTranslation()
  const flow = useChangePassword(email)
  const panelId = useId()

  return (
    <div className={styles.panel}>
      <ItemGroup title={t('web.profile.accountSettings')}>
        <Item
          onClick={() => (flow.open ? flow.close() : void flow.start())}
          aria-expanded={flow.open}
          aria-controls={flow.open ? panelId : undefined}
          data-testid="profile-change-password"
        >
          <ItemContent>
            <ItemTitle>{t('web.profile.changePassword')}</ItemTitle>
            <ItemDescription>{t('web.profile.changePasswordDescription', { email })}</ItemDescription>
          </ItemContent>
          <ItemActions><Icon name={flow.open ? 'chevron-up' : 'chevron-down'} size={18} /></ItemActions>
        </Item>
      </ItemGroup>
      {flow.open && (
        <div id={panelId} className={styles.panel}>
          {flow.phase === 'sending'
            ? (
                <p className={styles.pending} role="status">
                  <Spinner size={16} />
                  {t('web.profile.sendingCode', { email })}
                </p>
              )
            : (
                <ResetPasswordForm
                  titleAs="h2"
                  title={t('web.profile.newPasswordTitle')}
                  description={t('web.profile.newPasswordDescription', { email })}
                  onSubmit={flow.submit}
                  onBack={flow.close}
                  backLabel={t('web.profile.cancel')}
                  loading={flow.submitting}
                  error={flow.error}
                  focusOnMount
                />
              )}
        </div>
      )}
    </div>
  )
}

function ConnectedAccounts({ providers }: { providers: readonly SocialAuthProviderName[] }) {
  const { t } = useTranslation()
  const { signInWithProvider } = useAuth()

  const connect = async (provider: SocialAuthProviderName) => {
    const label = t(`web.profile.providers.${provider}`)
    try {
      await signInWithProvider(provider)
    } catch (err) {
      notify.error(isAuthError(err) && err.message ? err.message : t('web.profile.connectFailed', { provider: label }))
    }
  }

  return (
    <ItemGroup title={t('web.profile.connectedAccounts')} footer={t('web.profile.connectedFooter')}>
      {providers.map((provider) => {
        const label = t(`web.profile.providers.${provider}`)
        return (
          <Item key={provider} onClick={() => void connect(provider)}>
            <ItemContent>
              <ItemTitle>{label}</ItemTitle>
              <ItemDescription>{t('web.profile.connectWith', { provider: label })}</ItemDescription>
            </ItemContent>
            <ItemActions><Icon name="link-2" size={18} /></ItemActions>
          </Item>
        )
      })}
    </ItemGroup>
  )
}

type Confirming = 'sign-out' | 'delete' | null

function DangerZone({ canDeleteAccount }: { canDeleteAccount: boolean }) {
  const { t } = useTranslation()
  const { signOut, deleteAccount } = useAuth()
  const [confirming, setConfirming] = useState<Confirming>(null)
  const [pending, setPending] = useState(false)
  const id = useId()
  const rowId = (which: Exclude<Confirming, null>) => `${id}-${which}`

  const ask = (which: Exclude<Confirming, null>) => setConfirming(which)
  const cancel = () => {
    const which = confirming
    setConfirming(null)
    // Back to the row that asked, once it is drawn again.
    if (which) requestAnimationFrame(() => document.getElementById(rowId(which))?.focus())
  }

  const confirmSignOut = async () => {
    setPending(true)
    try {
      await signOut()
      notify.success(t('web.profile.signedOut'))
    } catch {
      notify.error(t('web.profile.signOutFailed'))
    } finally {
      setPending(false)
    }
  }

  const confirmDelete = async () => {
    setPending(true)
    try {
      await deleteAccount()
      notify.success(t('web.profile.accountDeleted'))
    } catch (err) {
      notify.error(isAuthError(err) && err.message ? err.message : t('web.profile.deleteFailed'))
    } finally {
      setPending(false)
    }
  }

  return (
    <ItemGroup title={t('web.profile.dangerZone')} data-testid="profile-danger-zone">
      {confirming === 'sign-out'
        ? (
            <ConfirmRow
              icon="log-out"
              title={t('web.profile.signOut')}
              message={t('web.profile.signOutConfirm')}
              confirmLabel={t('web.profile.signOut')}
              pending={pending}
              onConfirm={() => void confirmSignOut()}
              onCancel={cancel}
            />
          )
        : (
            <Item id={rowId('sign-out')} onClick={() => ask('sign-out')} data-testid="profile-sign-out">
              <ItemMedia><Icon name="log-out" size={20} className={styles.destructiveIcon} /></ItemMedia>
              <ItemContent><ItemTitle className={styles.destructive}>{t('web.profile.signOut')}</ItemTitle></ItemContent>
            </Item>
          )}
      {canDeleteAccount && (confirming === 'delete'
        ? (
            <ConfirmRow
              icon="trash"
              title={t('web.profile.deleteAccount')}
              message={t('web.profile.deleteConfirm')}
              confirmLabel={t('web.profile.delete')}
              pending={pending}
              onConfirm={() => void confirmDelete()}
              onCancel={cancel}
            />
          )
        : (
            <Item id={rowId('delete')} onClick={() => ask('delete')} data-testid="profile-delete-account">
              <ItemMedia><Icon name="trash" size={20} className={styles.destructiveIcon} /></ItemMedia>
              <ItemContent><ItemTitle className={styles.destructive}>{t('web.profile.deleteAccount')}</ItemTitle></ItemContent>
            </Item>
          ))}
    </ItemGroup>
  )
}

/** A destructive row's second step, in place: the question, Cancel (focused, the safe answer) and the action. Escape cancels. */
function ConfirmRow({
  icon,
  title,
  message,
  confirmLabel,
  pending,
  onConfirm,
  onCancel,
}: {
  icon: IconName
  title: string
  message: string
  confirmLabel: string
  pending: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  const { t } = useTranslation()
  const cancelRef = useRef<HTMLButtonElement>(null)
  const titleId = useId()

  // The row the visitor pressed is gone; its question takes focus on the safe answer.
  useEffect(() => {
    cancelRef.current?.focus()
  }, [])

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === 'Escape' && !pending) {
      event.stopPropagation()
      onCancel()
    }
  }

  return (
    <Item className={styles.confirm} onKeyDown={onKeyDown} aria-labelledby={titleId} data-testid="profile-confirm">
      <ItemMedia><Icon name={icon} size={20} className={styles.destructiveIcon} /></ItemMedia>
      <ItemContent>
        <ItemTitle id={titleId} className={styles.destructive}>{title}</ItemTitle>
        <ItemDescription>{message}</ItemDescription>
        <div className={styles.confirmActions}>
          <Button ref={cancelRef} preset="outline" disabled={pending} onClick={onCancel}>
            {t('web.profile.cancel')}
          </Button>
          <Button preset="destructive" loading={pending} onClick={onConfirm} data-testid="profile-confirm-action">
            {confirmLabel}
          </Button>
        </div>
      </ItemContent>
    </Item>
  )
}
