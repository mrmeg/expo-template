/**
 * `/settings`: the Expo screen's rows (`app/(main)/(tabs)/settings.tsx`), one
 * preference per row with its control trailing.
 *
 * Every control is drawn by the server as the visitor left it: the theme and
 * contrast preferences ride in cookies (`~/app/theme`), and the language is
 * the request's. The Expo screen's Style row is not here: the web kit draws
 * one look.
 */
import { useTranslation } from 'react-i18next'

import Config from '@/client/config'

import { LANGUAGES, type Language } from '~/app/hints'
import { setLanguage } from '~/app/i18n'
import {
  getSystemContrast,
  setContrastPreference,
  useContrastPreference,
  useResolvedContrast,
  useResolvedScheme,
  useThemePreference,
} from '~/app/theme'
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
  Page,
  PageHeader,
  Select,
  SelectItem,
  Switch,
  Text,
  ThemeSelector,
} from '~/kit'
import Constants from '~/platform/expo-constants'

import styles from './SettingsPage.module.css'

/** Each language is named in its own language, so it stays findable whatever the page is set to. */
const LANGUAGE_NAMES: Record<Language, string> = { en: 'English', es: 'Español' }

function isLanguage(value: string): value is Language {
  return (LANGUAGES as readonly string[]).includes(value)
}

export function SettingsPage() {
  const { t, i18n } = useTranslation()
  const themePreference = useThemePreference()
  const scheme = useResolvedScheme()
  const contrastPreference = useContrastPreference()
  const contrast = useResolvedContrast()
  const primary = i18n.language.split('-')[0] ?? ''
  const language: Language = isLanguage(primary) ? primary : 'en'

  // The switch shows the level in use. Landing back on the device's own level
  // returns to following the device, so a later change there still applies.
  const changeContrast = (checked: boolean) => {
    const desired = checked ? 'more' : 'standard'
    setContrastPreference(desired === getSystemContrast() ? 'system' : desired)
  }

  return (
    <Page>
      <PageHeader title={t('web.nav.settings')} />

      <div className={styles.groups}>
        <ItemGroup title={t('settings.preferences')} footer={t('web.settings.preferencesFooter')}>
          <Item>
            <ItemContent>
              <ItemTitle id="settings-theme">{t('settings.themeTitle')}</ItemTitle>
              {themePreference === 'system' && (
                <ItemDescription>
                  {scheme === undefined
                    // A first visit: the server has no cookie to say which scheme the device asked for.
                    ? t('settings.contrastMatchesDevice')
                    : t('settings.matchesDevice', { scheme: t(`settings.theme.${scheme}`) })}
                </ItemDescription>
              )}
            </ItemContent>
            <ItemActions>
              <ThemeSelector
                aria-labelledby="settings-theme"
                labels={{
                  system: t('settings.theme.system'),
                  light: t('settings.theme.light'),
                  dark: t('settings.theme.dark'),
                }}
              />
            </ItemActions>
          </Item>

          <Item>
            <ItemContent>
              <ItemTitle id="settings-contrast">{t('settings.contrastTitle')}</ItemTitle>
              {contrastPreference === 'system' && <ItemDescription>{t('settings.contrastMatchesDevice')}</ItemDescription>}
            </ItemContent>
            <ItemActions>
              <Switch aria-labelledby="settings-contrast" checked={contrast === 'more'} onCheckedChange={changeContrast} />
            </ItemActions>
          </Item>

          <Item>
            <ItemContent>
              <ItemTitle id="settings-language">{t('settings.language')}</ItemTitle>
            </ItemContent>
            <ItemActions>
              <Select
                size="sm"
                aria-labelledby="settings-language"
                value={language}
                onValueChange={(next) => {
                  if (isLanguage(next)) setLanguage(i18n, next)
                }}
              >
                {LANGUAGES.map(code => (
                  <SelectItem key={code} value={code} label={LANGUAGE_NAMES[code]} />
                ))}
              </Select>
            </ItemActions>
          </Item>
        </ItemGroup>

        <ItemGroup title={t('settings.about')}>
          <Item>
            <ItemContent>
              <ItemTitle>{t('settings.version')}</ItemTitle>
            </ItemContent>
            <ItemActions>
              <Text tone="dim">{Constants.expoConfig.version}</Text>
            </ItemActions>
          </Item>
          <Item>
            <ItemContent>
              <ItemTitle>{t('settings.environment')}</ItemTitle>
            </ItemContent>
            <ItemActions>
              <Text tone="dim">{t(__DEV__ ? 'web.settings.development' : 'web.settings.production')}</Text>
            </ItemActions>
          </Item>
          <Item>
            <ItemContent>
              <ItemTitle>{t('settings.apiUrl')}</ItemTitle>
            </ItemContent>
            <ItemActions>
              <Text tone="dim" family="mono" size="sm" truncate className={styles.value}>
                {Config.apiUrl || '—'}
              </Text>
            </ItemActions>
          </Item>
        </ItemGroup>
      </div>
    </Page>
  )
}
