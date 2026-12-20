/**
 * Translations: the Expo app's own files (`client/features/i18n/translations`)
 * plus the strings only the web app shows, under `web.`: the shell's
 * (`./translations`) and each feature's (`src/features/<name>/strings.ts`,
 * which exports `strings = { en, es }` and lands under `web.<name>.`).
 *
 * One i18next instance per router, which is one per request on the server, so
 * two visitors in different languages never share one. The language comes from
 * the request hints (`hints.ts`): the `lang` cookie, else `Accept-Language`,
 * so the server draws the page in the visitor's language and the browser
 * hydrates in the same one. Both languages are in the bundle; a fork with many
 * would load each on demand before hydrating.
 */
import { createInstance, type i18n as I18n } from 'i18next'
import { initReactI18next } from 'react-i18next'

import en from '@/client/features/i18n/translations/en'
import es from '@/client/features/i18n/translations/es'

import { FALLBACK_LANGUAGE, LANGUAGE_COOKIE, type Language } from '@mrmeg/web-ui/ssr'
import webEn from './translations/en'
import webEs from './translations/es'

const YEAR = 60 * 60 * 24 * 365

type FeatureStrings = { strings: Record<Language, Record<string, unknown>> }

/** Every feature's strings file, found by name so adding a feature edits no shared file. */
const FEATURES = import.meta.glob<FeatureStrings>('../features/*/strings.ts', { eager: true })

function featureStrings(language: Language): Record<string, unknown> {
  const merged: Record<string, unknown> = {}
  for (const [path, module] of Object.entries(FEATURES)) {
    const name = /\/features\/([^/]+)\/strings\.ts$/.exec(path)?.[1]
    if (name !== undefined) merged[name] = module.strings[language]
  }
  return merged
}

export function createI18n(language: Language): I18n {
  const instance = createInstance()
  void instance.use(initReactI18next).init({
    resources: {
      en: { translation: { ...en, web: { ...featureStrings('en'), ...webEn } } },
      es: { translation: { ...es, web: { ...featureStrings('es'), ...webEs } } },
    },
    lng: language,
    fallbackLng: FALLBACK_LANGUAGE,
    // Inline resources: ready before the first render, on the server too.
    initAsync: false,
    interpolation: { escapeValue: false },
    react: { useSuspense: false },
  })
  return instance
}

/** Switches the language and remembers it for the next request. */
export function setLanguage(instance: I18n, language: Language): void {
  void instance.changeLanguage(language)
  document.documentElement.lang = language
  document.cookie = `${LANGUAGE_COOKIE}=${language}; path=/; max-age=${YEAR}; SameSite=Lax`
}
