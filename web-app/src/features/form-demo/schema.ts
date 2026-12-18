/**
 * The form demo's rules: the Expo screen's (`app/(main)/(demos)/form-demo.tsx`)
 * as a zod schema, with its messages, in its order. Each field shows its first
 * failing rule.
 *
 * The Expo screen keeps these rules inside its route file, which imports
 * `react-native` and exports none of them, so the web app cannot import them.
 * Moving `validateEmail`, `validatePassword` and the per-field checks to
 * `client/logic/` would let both apps read one copy.
 */
import * as z from 'zod/mini'

/** The Expo screen's email check: no spaces, one `@`, and a dot after it. Run on the value as typed. */
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export type PasswordRule = 'length' | 'upper' | 'lower' | 'number'

/** What a password still lacks, in the Expo screen's order. Empty once it passes. */
export function passwordNeeds(password: string): PasswordRule[] {
  const needs: PasswordRule[] = []
  if (password.length < 8) needs.push('length')
  if (!/[A-Z]/.test(password)) needs.push('upper')
  if (!/[a-z]/.test(password)) needs.push('lower')
  if (!/[0-9]/.test(password)) needs.push('number')
  return needs
}

export type PasswordStrength = 'weak' | 'fair' | 'good' | 'strong'

/** The Expo screen's meter: a point for each rule met; one or none is weak. */
export function passwordStrength(password: string): PasswordStrength {
  const score = 4 - passwordNeeds(password).length
  if (score <= 1) return 'weak'
  if (score === 2) return 'fair'
  if (score === 3) return 'good'
  return 'strong'
}

type Translate = (key: string, options?: Record<string, unknown>) => string

/** The schema, with its messages in the visitor's language. */
export function createFormDemoSchema(t: Translate) {
  const needsMessage = (password: string) =>
    t('web.form-demo.passwordNeeds', {
      needs: passwordNeeds(password).map(rule => t(`web.form-demo.rules.${rule}`)).join(', '),
    })

  return z
    .object({
      // Trimmed first, so the name submitted has no stray spaces either.
      name: z.string().check(
        z.trim(),
        z.minLength(1, t('errors.nameRequired')),
        z.minLength(2, t('errors.nameTooShort')),
      ),
      email: z.string().check(
        z.refine(value => value.trim() !== '', t('errors.emailRequired')),
        z.regex(EMAIL, t('errors.invalidEmail')),
      ),
      password: z.string().check(
        z.minLength(1, t('errors.passwordRequired')),
        z.refine(value => value === '' || passwordNeeds(value).length === 0, {
          error: issue => needsMessage(typeof issue.input === 'string' ? issue.input : ''),
        }),
      ),
      confirmPassword: z.string().check(z.minLength(1, t('errors.confirmPasswordRequired'))),
      agreeToTerms: z.boolean().check(z.refine(value => value, t('web.form-demo.termsRequired'))),
    })
    .check(
      z.refine(values => values.confirmPassword === '' || values.confirmPassword === values.password, {
        message: t('errors.passwordMismatch'),
        path: ['confirmPassword'],
      }),
    )
}

export type FormDemoValues = z.infer<ReturnType<typeof createFormDemoSchema>>
