/**
 * `/developer`: the Expo app's developer tools
 * (`app/(main)/(demos)/developer.tsx`) on the web kit: stack header, 640px
 * centered column, and the same five groups (Environment, Configuration,
 * Storage inspector, Auth demo, Debug tools).
 */
import { Link } from '@tanstack/react-router'
import { Fragment, useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'

import Config from '@/client/config'
import { getAuthProvider } from '@/client/features/auth/provider'
import { clear } from '@/client/lib/storage'

import { useResolvedScheme } from '@mrmeg/web-ui/ssr'
import {
  Alert,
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
  Text,
} from '@mrmeg/web-ui'
import Constants from '@mrmeg/web-ui/platform/expo-constants'
import { Platform } from '@mrmeg/web-ui/platform/react-native'

import styles from './DeveloperPage.module.css'
import { readStorage, type StoredEntry } from './tools'

const PROVIDER_LABELS = { clerk: 'Clerk', cognito: 'Cognito' } as const

export function DeveloperPage() {
  const { t } = useTranslation()
  // Thrown during render, so the route's error screen catches it as it would a real one.
  const [throwTestError, setThrowTestError] = useState(false)
  if (throwTestError) throw new Error(t('web.developer.testError'))

  return (
    <div className={styles.screen} data-testid="developer-page">
      <div className={styles.content}>
        <EnvironmentGroup />
        <ConfigurationGroup />
        <StorageGroup />
        <AuthDemoGroup />
        <ItemGroup title={t('web.developer.debug')} footer={t('web.developer.debugFooter')}>
          <Item onClick={() => setThrowTestError(true)} data-testid="developer-trigger-error">
            <ItemContent>
              <ItemTitle className={styles.destructive}>{t('web.developer.triggerError')}</ItemTitle>
              <ItemDescription>{t('web.developer.triggerErrorDescription')}</ItemDescription>
            </ItemContent>
          </Item>
        </ItemGroup>
      </div>
    </div>
  )
}

/** A label with its value beside it, as the Expo screen's `InfoRow`. The value wraps rather than being cut. */
function ValueRow({ label, value }: { label: string; value: string }) {
  return (
    <Item>
      <ItemContent>
        <ItemTitle>{label}</ItemTitle>
      </ItemContent>
      <ItemActions className={styles.value}>
        <Text as="span" size="base" tone="dim">
          {value}
        </Text>
      </ItemActions>
    </Item>
  )
}

function EnvironmentGroup() {
  const { t } = useTranslation()
  const scheme = useResolvedScheme()
  const sdkVersion = Constants.expoConfig.sdkVersion ?? 'N/A'
  return (
    <ItemGroup title={t('web.developer.environment')}>
      <ValueRow label={t('web.developer.mode')} value={__DEV__ ? t('web.developer.development') : t('web.developer.production')} />
      <ValueRow label={t('web.developer.platform')} value={Platform.OS} />
      <ValueRow label={t('web.developer.version')} value={Platform.Version ?? '0.0.0'} />
      <ValueRow label={t('web.developer.theme')} value={scheme ?? 'system'} />
      <ValueRow label={t('web.developer.expoSdk')} value={sdkVersion} />
      <ValueRow label={t('web.developer.appVersion')} value={Constants.expoConfig.version} />
    </ItemGroup>
  )
}

function ConfigurationGroup() {
  const { t } = useTranslation()
  return (
    <ItemGroup title={t('web.developer.configuration')}>
      <ValueRow label={t('web.developer.apiUrl')} value={Config.apiUrl || t('web.developer.notSet')} />
      <ValueRow label={t('web.developer.catchErrors')} value={Config.catchErrors} />
    </ItemGroup>
  )
}

function AuthDemoGroup() {
  const { t } = useTranslation()
  const provider = getAuthProvider()
  return (
    <ItemGroup title={t('web.developer.authDemo')}>
      <Item asChild>
        <Link to="/auth-demo">
          <ItemContent>
            <ItemTitle>{t('web.developer.openAuthDemo')}</ItemTitle>
            <ItemDescription>
              {provider === null
                ? t('web.developer.authOff')
                : t('web.developer.openAuthDemoDescription', { provider: PROVIDER_LABELS[provider] })}
            </ItemDescription>
          </ItemContent>
          <ItemChevron />
        </Link>
      </Item>
    </ItemGroup>
  )
}

function StorageGroup() {
  const { t } = useTranslation()
  const [entries, setEntries] = useState<StoredEntry[]>([])
  const [loading, setLoading] = useState(false)
  const [expanded, setExpanded] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      setEntries(await readStorage())
    } finally {
      setLoading(false)
    }
  }, [])

  const clearAll = async () => {
    setLoading(true)
    try {
      await clear()
      setExpanded(null)
      setEntries([])
      notify.success(t('web.developer.cleared'))
    } finally {
      setLoading(false)
    }
  }

  const empty = entries.length === 0
  const confirmClear = () => {
    if (empty || loading) return
    Alert.show({
      title: t('web.developer.confirmTitle'),
      message: t('web.developer.confirmDescription'),
      buttons: [
        { text: t('web.developer.cancel'), style: 'cancel' },
        { text: t('web.developer.confirmClear'), style: 'destructive', onPress: () => void clearAll() },
      ],
    })
  }

  const footer = empty
    ? loading
      ? t('web.developer.storageLoading')
      : t('web.developer.storageEmpty')
    : undefined

  return (
    <ItemGroup title={t('web.developer.storage')} footer={footer} data-testid="developer-storage">
      <div className={styles.buttonRow}>
        <Button preset="outline" size="sm" leftIcon="refresh-cw" disabled={loading} onClick={() => void refresh()}>
          {t('web.developer.refresh')}
        </Button>
        <Button
          preset="destructive"
          size="sm"
          leftIcon="trash"
          aria-disabled={loading || empty || undefined}
          onClick={confirmClear}
          data-testid="developer-clear-storage"
        >
          {t('web.developer.clearAll')}
        </Button>
      </div>
      {entries.map((entry) => {
        const open = expanded === entry.key
        const valueId = `storage-value-${entry.key}`
        return (
          <Fragment key={entry.key}>
            <Item
              onClick={() => setExpanded(open ? null : entry.key)}
              aria-expanded={open}
              aria-controls={open ? valueId : undefined}
            >
              <ItemContent>
                <div className={styles.storageKeyRow}>
                  <Icon name={open ? 'chevron-down' : 'chevron-right'} size={16} className={styles.disclosure} />
                  <Text as="span" family="mono" size="sm" className={styles.storageKey}>
                    {entry.key}
                  </Text>
                </div>
                {open && (
                  <pre id={valueId} className={styles.storedValue}>
                    {entry.sensitive ? t('web.developer.hiddenValue') : JSON.stringify(entry.value, null, 2)}
                  </pre>
                )}
              </ItemContent>
            </Item>
          </Fragment>
        )
      })}
    </ItemGroup>
  )
}
