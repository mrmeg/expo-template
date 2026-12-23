/**
 * The Profile page's account: the Expo profile tab (`app/(main)/(tabs)/profile.tsx`)
 * group for group, through its shared logic: centered 100px avatar header,
 * 640px column, no top page header, and the five flat groups.
 */
import { useCallback, useId, useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { useAuth } from '@/client/features/auth/hooks/useAuth'
import { isAuthError, type SocialAuthProviderName } from '@/client/features/auth/provider'
import { useAuthStore } from '@/client/features/auth/stores/authStore'
import { useChangePasswordFlow } from '@/client/features/profile/hooks/useChangePassword'
import { useProfileStore, type ProfilePreferences } from '@/client/features/profile/profileStore'
import { useAccountCapabilities } from '@/client/features/profile/useAccountCapabilities'

import { BillingSection } from '~/features/billing/BillingSection'
import {
  Alert,
  Button,
  Collapsible,
  CollapsibleContent,
  cx,
  Icon,
  Item,
  ItemActions,
  ItemChevron,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
  notify,
  Skeleton,
  Spinner,
  Switch,
  Text,
} from '@mrmeg/web-ui'

import { ChangePasswordDialog } from './ChangePasswordDialog'
import { EditProfileDialog } from './EditProfileDialog'
import styles from './ProfilePage.module.css'

export function AccountView() {
  const { t } = useTranslation()
  const user = useAuthStore(s => s.user)
  const authenticated = useAuthStore(s => s.state) === 'authenticated'
  const capabilities = useAccountCapabilities(user?.email)
  const loaded = useProfileStore(s => s.hasLoadedProfile)
  const displayName = useProfileStore(s => s.displayName)
  const [editOpen, setEditOpen] = useState(false)

  const fallbackName = user?.username || t('web.profile.fallbackName')
  const showDangerZone = authenticated || capabilities.canDeleteAccount

  return (
    <div className={styles.screen} data-testid="profile-account">
      <h1 className="visually-hidden">{t('web.nav.profile')}</h1>

      <div className={styles.column}>
        <div className={styles.headerSection}>
          <button
            type="button"
            className={styles.avatarButton}
            onClick={() => setEditOpen(true)}
            aria-label={t('web.profile.editProfile')}
            aria-haspopup="dialog"
            data-testid="profile-avatar"
          >
            <Icon name="user" size={48} />
          </button>
          {loaded
            ? (
                <Text
                  size="xl"
                  weight="bold"
                  as="p"
                  align="center"
                  truncate
                  className={cx(styles.name, !user?.email && styles.nameSpaced)}
                  data-testid="profile-name"
                >
                  {displayName || fallbackName}
                </Text>
              )
            : <Skeleton width="12em" height="1.5rem" className={styles.nameSpaced} />}
          {user?.email
            ? (
                <Text size="base" tone="dim" align="center" truncate className={styles.email}>
                  {user.email}
                </Text>
              )
            : null}
          <Button
            preset="outline"
            size="sm"
            leftIcon="pencil"
            className={styles.editButton}
            onClick={() => setEditOpen(true)}
            aria-haspopup="dialog"
            data-testid="profile-edit"
          >
            {t('web.profile.editProfile')}
          </Button>
        </div>

        <BillingSection title={t('web.profile.accountInfo')}>
          <Item>
            <ItemContent><ItemTitle>{t('web.profile.userId')}</ItemTitle></ItemContent>
            <ItemActions>
              <ItemDescription data-testid="profile-user-id">{user?.userId ? `${user.userId.slice(0, 8)}…` : '—'}</ItemDescription>
            </ItemActions>
          </Item>
        </BillingSection>

        <AccountSettings email={capabilities.canResetPassword ? user?.email : undefined} />

        <ItemGroup title={t('web.profile.notifications')} data-testid="profile-notifications">
          <PreferenceRow preference="emailNotifications" title={t('web.profile.emailNotifications')} />
          <PreferenceRow preference="pushNotifications" title={t('web.profile.pushNotifications')} />
          <PreferenceRow preference="marketingEmails" title={t('web.profile.marketingEmails')} />
        </ItemGroup>

        {capabilities.socialProviders.length > 0 && <ConnectedAccounts providers={capabilities.socialProviders} />}

        {showDangerZone && <DangerZone canSignOut={authenticated} canDeleteAccount={capabilities.canDeleteAccount} />}
      </div>

      <EditProfileDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        authEnabled={capabilities.authEnabled}
        fallbackName={fallbackName}
      />
    </div>
  )
}

/** Change password (when the provider can email a code to the account) and the privacy switches behind their row. */
function AccountSettings({ email }: { email: string | undefined }) {
  const { t } = useTranslation()
  const onEmailCheckRequired = useCallback(() => {
    notify.info(t('web.profile.checkEmailToFinish'))
  }, [t])
  const onStartError = useCallback((message: string) => {
    notify.error(message)
  }, [])
  const onSuccess = useCallback(() => {
    notify.success(t('web.profile.passwordUpdated'))
  }, [t])
  const messages = useMemo(
    () => ({
      resetCodeFailed: t('web.profile.resetCodeFailed'),
      passwordUpdateFailed: t('web.profile.passwordUpdateFailed'),
    }),
    [t],
  )
  const flow = useChangePasswordFlow(email, {
    onEmailCheckRequired,
    onStartError,
    onSuccess,
    messages,
  })
  const [privacyOpen, setPrivacyOpen] = useState(false)
  const privacyId = useId()

  return (
    <Collapsible open={privacyOpen} onOpenChange={setPrivacyOpen}>
      <ItemGroup title={t('web.profile.accountSettings')}>
        {email !== undefined && (
          <Item onClick={() => void flow.start()} aria-haspopup="dialog" data-testid="profile-change-password">
            <ItemContent>
              <ItemTitle>{t('web.profile.changePassword')}</ItemTitle>
              <ItemDescription>{t('web.profile.changePasswordDescription', { email })}</ItemDescription>
            </ItemContent>
            <ItemChevron />
          </Item>
        )}
        <Item
          onClick={() => setPrivacyOpen(open => !open)}
          aria-expanded={privacyOpen}
          aria-controls={privacyId}
          data-testid="profile-privacy-toggle"
        >
          <ItemContent><ItemTitle>{t('web.profile.privacySettings')}</ItemTitle></ItemContent>
          <ItemActions><Icon name={privacyOpen ? 'chevron-up' : 'chevron-down'} size={18} className={styles.muted} /></ItemActions>
        </Item>
      </ItemGroup>
      <CollapsibleContent id={privacyId}>
        <ItemGroup data-testid="profile-privacy-settings">
          <PreferenceRow
            preference="publicProfile"
            title={t('web.profile.publicProfile')}
            description={t('web.profile.publicProfileDescription')}
          />
          <PreferenceRow
            preference="analytics"
            title={t('web.profile.shareAnalytics')}
            description={t('web.profile.shareAnalyticsDescription')}
          />
        </ItemGroup>
      </CollapsibleContent>
      {email !== undefined && <ChangePasswordDialog flow={flow} email={email} />}
    </Collapsible>
  )
}

type SwitchPreference = { [K in keyof ProfilePreferences]: ProfilePreferences[K] extends boolean ? K : never }[keyof ProfilePreferences]

/** A switch row over one profile preference, named by its title. A skeleton until the store has read this device's values. */
function PreferenceRow({ preference, title, description }: { preference: SwitchPreference; title: ReactNode; description?: ReactNode }) {
  const id = useId()
  const loaded = useProfileStore(s => s.hasLoadedProfile)
  const checked = useProfileStore(s => s[preference])
  const setPreference = useProfileStore(s => s.setPreference)

  return (
    <Item>
      <ItemContent>
        <ItemTitle id={`${id}-title`}>{title}</ItemTitle>
        {description !== undefined && <ItemDescription id={`${id}-description`}>{description}</ItemDescription>}
      </ItemContent>
      <ItemActions>
        {loaded
          ? (
              <Switch
                checked={checked}
                onCheckedChange={value => setPreference(preference, value)}
                aria-labelledby={`${id}-title`}
                aria-describedby={description !== undefined ? `${id}-description` : undefined}
                data-testid={`profile-switch-${preference}`}
              />
            )
          : <Skeleton width={44} height={24} radius="full" />}
      </ItemActions>
    </Item>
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
            <ItemActions><Icon name="link-horizontal" size={18} className={styles.primaryIcon} /></ItemActions>
          </Item>
        )
      })}
    </ItemGroup>
  )
}

type DangerAction = 'sign-out' | 'delete'

function DangerZone({ canSignOut, canDeleteAccount }: { canSignOut: boolean; canDeleteAccount: boolean }) {
  const { t } = useTranslation()
  const { signOut, deleteAccount } = useAuth()
  const [pending, setPending] = useState<DangerAction | null>(null)

  const run = async (action: DangerAction) => {
    setPending(action)
    try {
      if (action === 'sign-out') {
        await signOut()
        notify.success(t('web.profile.signedOut'))
      } else {
        await deleteAccount()
        notify.success(t('web.profile.accountDeleted'))
      }
    } catch (err) {
      if (action === 'sign-out') notify.error(t('web.profile.signOutFailed'))
      else notify.error(isAuthError(err) && err.message ? err.message : t('web.profile.deleteFailed'))
    } finally {
      setPending(null)
    }
  }

  const ask = (action: DangerAction) => {
    if (pending !== null) return
    const label = action === 'sign-out' ? t('web.profile.signOut') : t('web.profile.deleteAccount')
    Alert.show({
      title: label,
      message: action === 'sign-out' ? t('web.profile.signOutConfirm') : t('web.profile.deleteConfirm'),
      buttons: [
        { text: t('web.profile.cancel'), style: 'cancel' },
        { text: label, style: 'destructive', onPress: () => void run(action) },
      ],
    })
  }

  return (
    <ItemGroup title={t('web.profile.dangerZone')} data-testid="profile-danger-zone">
      {canSignOut && (
        <DangerRow
          icon="log-out"
          title={t('web.profile.signOut')}
          pending={pending === 'sign-out'}
          onClick={() => ask('sign-out')}
          data-testid="profile-sign-out"
        />
      )}
      {canDeleteAccount && (
        <DangerRow
          icon="trash"
          title={t('web.profile.deleteAccount')}
          pending={pending === 'delete'}
          onClick={() => ask('delete')}
          data-testid="profile-delete-account"
        />
      )}
    </ItemGroup>
  )
}

function DangerRow({
  icon,
  title,
  pending,
  onClick,
  ...rest
}: {
  icon: 'log-out' | 'trash'
  title: string
  pending: boolean
  onClick: () => void
  'data-testid': string
}) {
  return (
    <Item onClick={onClick} aria-haspopup="dialog" aria-busy={pending || undefined} data-testid={rest['data-testid']}>
      <ItemMedia><Icon name={icon} size={20} className={styles.destructive} /></ItemMedia>
      <ItemContent><ItemTitle className={styles.destructive}>{title}</ItemTitle></ItemContent>
      {pending && <ItemActions><Spinner size={16} /></ItemActions>}
    </Item>
  )
}
