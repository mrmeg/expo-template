/**
 * The Profile page's account: the Expo profile tab (`app/(main)/(tabs)/profile.tsx`)
 * group for group, through its shared logic: the auth store and `useAuth`
 * (sign out, delete, social sign-in), `useAccountCapabilities` (which rows
 * this provider and session may offer), the profile store (the display name
 * and the switches, kept on this device), and the billing client
 * (`~/features/billing`).
 *
 * With sign-in not configured it draws as the Expo tab does then, signed out
 * but whole: the name, the preferences and the free plan, and in place of the
 * danger zone a row that says what to set. That branch is drawn on the
 * server, so the stored preferences show only once read
 * (`useHydrateProfile`, called by the page): until then their rows hold
 * skeletons, on the server and in the first client render alike.
 *
 * Sign out and Delete account ask first in the kit's `Alert`, as the Expo tab
 * does; Cancel (or Escape) puts focus back on the row.
 */
import { useId, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { useAuth } from '@/client/features/auth/hooks/useAuth'
import { isAuthError, type SocialAuthProviderName } from '@/client/features/auth/provider'
import { useAuthStore } from '@/client/features/auth/stores/authStore'
import { useProfileStore, type ProfilePreferences } from '@/client/features/profile/profileStore'
import { useAccountCapabilities } from '@/client/features/profile/useAccountCapabilities'

import { BillingSection } from '~/features/billing/BillingSection'
import {
  Alert,
  Button,
  Collapsible,
  CollapsibleContent,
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
  Page,
  PageHeader,
  Skeleton,
  Spinner,
  Switch,
  Text,
} from '~/kit'

import { ChangePasswordDialog } from './ChangePasswordDialog'
import { EditProfileDialog } from './EditProfileDialog'
import styles from './ProfilePage.module.css'
import { useChangePassword } from './useChangePassword'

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
    <Page data-testid="profile-account">
      <PageHeader title={t('web.nav.profile')} />

      <div className={styles.identity}>
        <div className={styles.avatar} aria-hidden>
          <Icon name="user" size={32} />
        </div>
        <div className={styles.identityText}>
          {loaded
            ? <Text semantic="subheading" as="p" truncate data-testid="profile-name">{displayName || fallbackName}</Text>
            : <Skeleton width="12em" height="1.5rem" />}
          {user?.email ? <Text tone="dim" truncate>{user.email}</Text> : null}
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

      {!capabilities.authEnabled && (
        <ItemGroup data-testid="profile-not-configured">
          <Item>
            <ItemMedia><Icon name="lock" size={20} className={styles.muted} /></ItemMedia>
            <ItemContent>
              <ItemTitle>{t('web.profile.notConfiguredTitle')}</ItemTitle>
              <ItemDescription>{t('web.profile.notConfiguredDescription')}</ItemDescription>
            </ItemContent>
          </Item>
        </ItemGroup>
      )}

      <EditProfileDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        authEnabled={capabilities.authEnabled}
        fallbackName={fallbackName}
      />
    </Page>
  )
}

/** Change password (when the provider can email a code to the account) and the privacy switches behind their row. */
function AccountSettings({ email }: { email: string | undefined }) {
  const { t } = useTranslation()
  const flow = useChangePassword(email)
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
        {/* `Item` draws its own button, so the disclosure's state is wired here rather than through `CollapsibleTrigger`. */}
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
            <ItemActions><Icon name="link-2" size={18} /></ItemActions>
          </Item>
        )
      })}
    </ItemGroup>
  )
}

type DangerAction = 'sign-out' | 'delete'

/**
 * Sign out and Delete account, each behind the kit's `Alert` with Cancel and
 * a button that names the action. The alert closes before the action runs, so
 * the row shows the wait and takes no second press until it ends.
 */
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
    // Not `disabled` while pending: the row keeps focus, and `ask` ignores the press.
    <Item onClick={onClick} aria-haspopup="dialog" aria-busy={pending || undefined} data-testid={rest['data-testid']}>
      <ItemMedia><Icon name={icon} size={20} className={styles.destructive} /></ItemMedia>
      <ItemContent><ItemTitle className={styles.destructive}>{title}</ItemTitle></ItemContent>
      {pending && <ItemActions><Spinner size={16} /></ItemActions>}
    </Item>
  )
}
