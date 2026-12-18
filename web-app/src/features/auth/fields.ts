/**
 * What every auth form's fields share: the Expo app's validators
 * (`client/features/auth/components/validators.ts`, plain functions, imported
 * unchanged) as react-hook-form rules, the attributes of an email field, and
 * how a flow error reads.
 */
import { useCallback, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'

import type { TranslateFn } from '@/client/features/auth/components/validators'

import type { FlowError } from './useAuthFlow'

/** `t`, narrowed to what the shared validators take. */
export function useTranslate(): TranslateFn {
  const { t } = useTranslation()
  return useCallback((key: string, options?: Record<string, unknown>) => String(options === undefined ? t(key) : t(key, options)), [t])
}

/** A shared validator (message, or `""` when valid) as a react-hook-form rule. */
export function rule(check: (value: string) => string) {
  return { validate: (value: string | undefined) => check(value ?? '') || true }
}

/** The attributes an email field carries everywhere. `autoComplete` differs by form. */
export const EMAIL_INPUT = {
  type: 'email',
  autoCapitalize: 'off',
  autoCorrect: 'off',
  spellCheck: false,
} as const

/** A confirmation code: the phone's number pad, and the code that just arrived offered above the keyboard. */
export const CODE_INPUT = {
  inputMode: 'numeric',
  autoComplete: 'one-time-code',
  autoCapitalize: 'off',
  autoCorrect: 'off',
  spellCheck: false,
} as const

/**
 * Enter in a field that has another after it: move to the next field while
 * that one is empty, as the Expo forms' "next" key does, and submit once it is
 * filled (a password manager fills both at once).
 */
export function nextOnEnter<Name extends string>(
  next: Name,
  form: { getValues: (name: Name) => unknown; setFocus: (name: Name) => void },
) {
  return (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
    const value = form.getValues(next)
    if (typeof value === 'string' && value !== '') return
    event.preventDefault()
    form.setFocus(next)
  }
}

/** The provider's own message when it gave one, else the flow's copy for the case. */
export function flowMessage(t: TranslateFn, error: FlowError | null | undefined): string | undefined {
  if (!error) return undefined
  return error.detail ?? t(error.key)
}
