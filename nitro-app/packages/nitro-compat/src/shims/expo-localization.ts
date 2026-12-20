/**
 * `expo-localization`, backed by `Modules/Host`'s `getPreferredLocales()` for the full
 * ordered device locale list, with a graceful `Intl.DateTimeFormat` fallback in unit tests
 * and non-native environments.
 */
import { getPreferredLocales } from '@mrmeg/nitro-host'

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

function numberSeparators(tag: string): { decimal: string | null; group: string | null } {
  try {
    const parts = new Intl.NumberFormat(tag).formatToParts(12345.6)
    const decimal = parts.find(part => part.type === 'decimal')?.value ?? '.'
    const group = parts.find(part => part.type === 'group')?.value ?? null
    return { decimal: decimal, group: group }
  } catch {
    try {
      const sep = (1.1).toLocaleString(tag).charAt(1) || '.'
      return { decimal: sep, group: null }
    } catch {
      return { decimal: '.', group: null }
    }
  }
}

/** Parses one BCP-47 locale tag (accepting either `-` or `_` separators) into an Expo `Locale`. */
export function parseLocaleTag(rawTag: string): Locale {
  const normalized = rawTag.trim().replace(/_/g, '-')
  const parts = normalized.split('-').filter(part => part.length > 0)
  const language = (parts[0] ?? 'en').toLowerCase()
  const rawRegion = parts.slice(1).find(part => /^[A-Za-z]{2}$/.test(part) || /^\d{3}$/.test(part))
  const region = rawRegion === undefined ? null : rawRegion.toUpperCase()
  const separators = numberSeparators(normalized || 'en-US')
  return {
    languageTag: normalized || 'en-US',
    languageCode: language || null,
    regionCode: region,
    textDirection: RTL.has(language) ? 'rtl' : 'ltr',
    currencyCode: null,
    decimalSeparator: separators.decimal,
    digitGroupingSeparator: separators.group,
  }
}

/** Parses an ordered list of BCP-47 locale tags into deduplicated Expo `Locale[]` entries. */
export function parseLocaleTags(tags: readonly string[]): Locale[] {
  const seen = new Set<string>()
  const result: Locale[] = []
  for (const raw of tags) {
    if (typeof raw !== 'string') continue
    const normalized = raw.trim().replace(/_/g, '-')
    if (normalized === '') continue
    const key = normalized.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    result.push(parseLocaleTag(normalized))
  }
  return result
}

export function getLocales(): Locale[] {
  try {
    if (typeof getPreferredLocales === 'function') {
      const nativeTags = getPreferredLocales()
      if (Array.isArray(nativeTags) && nativeTags.length > 0) {
        const parsed = parseLocaleTags(nativeTags)
        if (parsed.length > 0) return parsed
      }
    }
  } catch {
    // Fall back to Intl below when native host is unavailable (e.g. unit tests).
  }
  return parseLocaleTags([deviceTag()])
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
