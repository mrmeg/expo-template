/**
 * `/settings`: the Expo screen's rows (`app/(main)/(tabs)/settings.tsx`), one
 * preference per row with its control trailing, in a centered 640px column
 * with no page header (top-level tab screens carry no header on web).
 *
 * Every control is drawn by the server as the visitor left it: the theme and
 * contrast preferences ride in cookies (`~/app/theme`), and the language is
 * the request's.
 */
import { useTranslation } from 'react-i18next'

import Config from '@/client/config'
import { APP_STYLES } from '@/client/features/app/appStyleStore'

import { LANGUAGES, type Language } from '@mrmeg/web-ui/ssr'
import { setLanguage } from '~/app/i18n'
import {
  getSystemContrast,
  setContrastPreference,
  setLookPreference,
  useContrastPreference,
  useLookPreference,
  useResolvedContrast,
  useResolvedScheme,
  useThemePreference,
} from '@mrmeg/web-ui/ssr'
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
  SegmentedControl,
  Select,
  SelectItem,
  Switch,
  Text,
  ThemeSelector,
} from '@mrmeg/web-ui'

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
  const appStyle = useLookPreference()
  const appStyleName = APP_STYLES.find(option => option.value === appStyle)?.look.name
  const primary = i18n.language.split('-')[0] ?? ''
  const language: Language = isLanguage(primary) ? primary : 'en'

  // The switch shows the level in use. Landing back on the device's own level
  // returns to following the device, so a later change there still applies.
  const changeContrast = (checked: boolean) => {
    const desired = checked ? 'more' : 'standard'
    setContrastPreference(desired === getSystemContrast() ? 'system' : desired)
  }

  return (
    <div className={styles.screen} data-testid="settings-screen">
      <h1 className="visually-hidden">{t('web.nav.settings')}</h1>

      <div className={styles.column}>
        <ItemGroup title={t('settings.preferences')}>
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
              <ItemTitle id="settings-style">{t('settings.styleTitle')}</ItemTitle>
              {appStyle === 'lumen' && <ItemDescription>{t('settings.styleLumen')}</ItemDescription>}
              {appStyle === 'lumen-lit' && <ItemDescription>{t('settings.styleLumenLit')}</ItemDescription>}
              {/* Look names, not translated: Refined, Lumen and Lumen lit are names.
                  Three of them need the row's full width, so the control sits
                  under the title rather than beside it. */}
              <SegmentedControl
                className={styles.styleControl}
                aria-labelledby="settings-style"
                values={APP_STYLES.map(option => option.look.name)}
                value={appStyleName}
                onValueChange={(name) => {
                  const next = APP_STYLES.find(option => option.look.name === name)
                  if (next) setLookPreference(next.value)
                }}
              />
            </ItemContent>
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
              <Text size="base" tone="dim" className={styles.value}>1.0.0</Text>
            </ItemActions>
          </Item>
          <Item>
            <ItemContent>
              <ItemTitle>{t('settings.environment')}</ItemTitle>
            </ItemContent>
            <ItemActions>
              <Text size="base" tone="dim" className={styles.value}>
                {t(__DEV__ ? 'web.settings.development' : 'web.settings.production')}
              </Text>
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
    </div>
  )
}
