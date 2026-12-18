/**
 * `expo-localization`, from the JavaScript engine's own locale (Hermes reads
 * the device's). Only the first locale is known; the user's full ordered list
 * needs a native call NitroUI does not make.
 */
export interface Locale {
  languageTag: string
  languageCode: string | null
  regionCode: string | null
  textDirection: 'ltr' | 'rtl' | null
  currencyCode: string | null
  decimalSeparator: string | null
  digitGroupingSeparator: string | null
}

const RTL = new Set(['ar', 'he', 'fa', 'ur', 'ps', 'sd', 'ug', 'yi', 'dv'])

function deviceTag(): string {
  try {
    return new Intl.DateTimeFormat().resolvedOptions().locale
  } catch {
    return 'en-US'
  }
}

export function getLocales(): Locale[] {
  const tag = deviceTag()
  const [language = 'en', ...rest] = tag.split('-')
  const region = rest.find(part => part.length === 2 || /^\d{3}$/.test(part))
  return [{
    languageTag: tag,
    languageCode: language,
    regionCode: region ?? null,
    textDirection: RTL.has(language) ? 'rtl' : 'ltr',
    currencyCode: null,
    decimalSeparator: (1.1).toLocaleString(tag).charAt(1) || '.',
    digitGroupingSeparator: null,
  }]
}

export function getCalendars(): { timeZone: string | null; uses24hourClock: boolean | null; calendar: string | null; firstWeekday: number | null }[] {
  let timeZone: string | null = null
  try {
    timeZone = new Intl.DateTimeFormat().resolvedOptions().timeZone
  } catch {
    timeZone = null
  }
  return [{ timeZone: timeZone, uses24hourClock: null, calendar: null, firstWeekday: null }]
}

export const useLocales = getLocales
export const useCalendars = getCalendars
