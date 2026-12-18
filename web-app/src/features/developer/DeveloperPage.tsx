/**
 * `/developer`: the Expo app's developer tools
 * (`app/(main)/(demos)/developer.tsx`), as far as they mean something in a
 * browser: the build's environment and configuration, the session, this
 * site's `localStorage`, and a test error for the error screen.
 *
 * Left out, because a browser has no such thing: the OS version and the Expo
 * SDK version (native build facts), and the Reactotron note (a desktop app
 * that attaches to a native build). The auth demo row opens Profile instead,
 * the web app's sign-in page.
 *
 * Everything that reads the browser (the theme preference, the session,
 * storage) starts from the state the server drew and fills in after
 * hydration, so the first render matches the server's.
 */
import { Link } from '@tanstack/react-router'
import { Fragment, useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import Config from '@/client/config'
import { getAuthProvider } from '@/client/features/auth/provider'
import { useAuthStore } from '@/client/features/auth/stores/authStore'

import { useThemePreference } from '~/app/theme'
import {
  Button,
  Icon,
  Item,
  ItemActions,
  ItemChevron,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
  notify,
  Page,
  PageHeader,
  Text,
} from '~/kit'
import Constants from '~/platform/expo-constants'
import { Platform } from '~/platform/react-native'

import styles from './DeveloperPage.module.css'
import { clearStorage, readStorage, type StoredEntry } from './tools'

const PROVIDER_LABELS = { clerk: 'Clerk', cognito: 'Cognito' } as const

export function DeveloperPage() {
  const { t } = useTranslation()
  // Thrown during render, so the route's error screen catches it as it would a real one.
  const [throwTestError, setThrowTestError] = useState(false)
  if (throwTestError) throw new Error(t('web.developer.testError'))

  return (
    <Page data-testid="developer-page">
      <PageHeader title={t('web.developer.title')} description={t('web.developer.description')} />
      <EnvironmentGroup />
      <ConfigurationGroup />
      <SessionGroup />
      <StorageGroup />
      <ItemGroup title={t('web.developer.debug')} footer={t('web.developer.debugFooter')}>
        <Item onClick={() => setThrowTestError(true)} data-testid="developer-trigger-error">
          <ItemContent>
            <ItemTitle className={styles.destructive}>{t('web.developer.triggerError')}</ItemTitle>
            <ItemDescription>{t('web.developer.triggerErrorDescription')}</ItemDescription>
          </ItemContent>
        </Item>
      </ItemGroup>
    </Page>
  )
}

/** A label with its value beside it, as the Expo screen's `InfoRow`. The value wraps rather than being cut. */
function ValueRow({ label, value, code = false }: { label: string; value: string; code?: boolean }) {
  return (
    <Item>
      <ItemContent>
        <ItemTitle>{label}</ItemTitle>
      </ItemContent>
      <ItemActions className={styles.value}>
        <Text as="span" size="base" tone="dim" family={code ? 'mono' : undefined}>
          {value}
        </Text>
      </ItemActions>
    </Item>
  )
}

function EnvironmentGroup() {
  const { t } = useTranslation()
  const theme = useThemePreference()
  return (
    <ItemGroup title={t('web.developer.environment')}>
      <ValueRow label={t('web.developer.mode')} value={__DEV__ ? t('web.developer.development') : t('web.developer.production')} />
      <ValueRow label={t('web.developer.platform')} value={Platform.OS} code />
      <ValueRow label={t('web.developer.theme')} value={t(`web.developer.themes.${theme}`)} />
      <ValueRow label={t('web.developer.appVersion')} value={Constants.expoConfig.version} code />
    </ItemGroup>
  )
}

function ConfigurationGroup() {
  const { t } = useTranslation()
  const provider = getAuthProvider()
  return (
    <ItemGroup title={t('web.developer.configuration')}>
      <ValueRow label={t('web.developer.apiUrl')} value={Config.apiUrl || t('web.developer.notSet')} code={Config.apiUrl !== ''} />
      <ValueRow label={t('web.developer.catchErrors')} value={Config.catchErrors} code />
      <ValueRow label={t('web.developer.signIn')} value={provider === null ? t('web.developer.off') : PROVIDER_LABELS[provider]} />
      <ValueRow label={t('web.developer.billing')} value={Config.billingEnabled ? t('web.developer.on') : t('web.developer.off')} />
    </ItemGroup>
  )
}

function SessionGroup() {
  const { t } = useTranslation()
  const provider = getAuthProvider()
  const state = useAuthStore(store => store.state)
  const user = useAuthStore(store => store.user)

  if (provider === null) {
    return (
      <ItemGroup title={t('web.developer.session')} footer={t('web.developer.authOff')}>
        <ValueRow label={t('web.developer.provider')} value={t('web.developer.off')} />
      </ItemGroup>
    )
  }

  const stateLabel = state === 'authenticated' && user !== null
    ? t('web.developer.signedInAs', { name: user.email ?? user.username })
    : state === 'unauthenticated'
      ? t('web.developer.signedOut')
      : t('web.developer.sessionChecking')

  return (
    <ItemGroup title={t('web.developer.session')}>
      <ValueRow label={t('web.developer.provider')} value={PROVIDER_LABELS[provider]} />
      <ValueRow label={t('web.developer.state')} value={stateLabel} />
      <Item asChild>
        <Link to="/profile">
          <ItemContent>
            <ItemTitle>{t('web.developer.openProfile')}</ItemTitle>
            <ItemDescription>{t('web.developer.openProfileDescription')}</ItemDescription>
          </ItemContent>
          <ItemChevron />
        </Link>
      </Item>
    </ItemGroup>
  )
}

function StorageGroup() {
  const { t } = useTranslation()
  // `null` until the first read, which runs after hydration: the server has no storage.
  const [entries, setEntries] = useState<StoredEntry[] | null>(null)
  const [expanded, setExpanded] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  const clearButton = useRef<HTMLButtonElement>(null)
  const cancelButton = useRef<HTMLButtonElement>(null)
  const returnFocus = useRef(false)

  const refresh = useCallback(() => setEntries(readStorage()), [])
  useEffect(refresh, [refresh])

  // The confirmation takes focus when it opens and gives it back when it closes.
  useEffect(() => {
    if (confirming) cancelButton.current?.focus()
    else if (returnFocus.current) clearButton.current?.focus()
    returnFocus.current = false
  }, [confirming])

  const cancel = () => {
    returnFocus.current = true
    setConfirming(false)
  }

  const clear = () => {
    clearStorage()
    setConfirming(false)
    setExpanded(null)
    refresh()
    notify.success(t('web.developer.cleared'))
  }

  const footer = entries === null
    ? t('web.developer.storageLoading')
    : entries.length === 0
      ? t('web.developer.storageEmpty')
      : t('web.developer.storageDescription')

  return (
    <div className={styles.block}>
      <ItemGroup title={t('web.developer.storage')} footer={footer} data-testid="developer-storage">
        {entries?.map((entry) => {
          const open = expanded === entry.key
          const valueId = `storage-value-${entry.key}`
          return (
            <Fragment key={entry.key}>
              <Item
                onClick={() => setExpanded(open ? null : entry.key)}
                aria-expanded={open}
                aria-controls={open ? valueId : undefined}
              >
                <Icon name={open ? 'chevron-down' : 'chevron-right'} size={16} className={styles.disclosure} />
                <ItemContent>
                  <ItemTitle className={styles.code}>{entry.key}</ItemTitle>
                </ItemContent>
              </Item>
              {open && (
                <Item>
                  <pre id={valueId} className={styles.storedValue}>
                    {entry.sensitive ? t('web.developer.hiddenValue', { count: entry.length }) : JSON.stringify(entry.value, null, 2)}
                  </pre>
                </Item>
              )}
            </Fragment>
          )
        })}
      </ItemGroup>

      {confirming
        ? (
            <div role="group" aria-labelledby="storage-confirm-title" className={styles.confirm} data-testid="developer-confirm">
              <Text id="storage-confirm-title" semantic="label">
                {t('web.developer.confirmTitle')}
              </Text>
              <Text size="base" tone="dim">
                {t('web.developer.confirmDescription')}
              </Text>
              <div className={styles.toolbar}>
                <Button ref={cancelButton} preset="ghost" size="sm" onClick={cancel}>
                  {t('web.developer.cancel')}
                </Button>
                <Button preset="destructive" size="sm" onClick={clear} data-testid="developer-confirm-clear">
                  {t('web.developer.confirmClear')}
                </Button>
              </div>
            </div>
          )
        : (
            <div className={styles.toolbar}>
              <Button preset="outline" size="sm" leftIcon="refresh-cw" onClick={refresh}>
                {t('web.developer.refresh')}
              </Button>
              <Button
                ref={clearButton}
                preset="destructive"
                size="sm"
                leftIcon="trash"
                disabled={entries === null || entries.length === 0}
                onClick={() => setConfirming(true)}
                data-testid="developer-clear-storage"
              >
                {t('web.developer.clearAll')}
              </Button>
            </div>
          )}
    </div>
  )
}

