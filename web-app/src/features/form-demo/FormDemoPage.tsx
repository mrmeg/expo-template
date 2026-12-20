/**
 * `/form-demo`: the Expo app's form validation demo
 * (`app/(main)/(demos)/form-demo.tsx`) on the web kit, matching its stack
 * header, 640px centered column, fields, strength bar, compact button row,
 * toast on submit, and validation features list.
 */
import { zodResolver } from '@hookform/resolvers/zod'
import { useId, useMemo, useState, type KeyboardEvent } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import {
  createFormDemoSchema,
  passwordStrength,
  type FormDemoMessages,
  type FormDemoValues,
  type PasswordRule,
  type PasswordStrength,
} from '@/client/logic/forms/formDemo'
import { Button, Checkbox, cx, notify, Text, TextInput } from '@mrmeg/web-ui'

import styles from './FormDemoPage.module.css'

/** The fields in the page's order: a submit with errors focuses the first that has one. */
const FIELDS = ['name', 'email', 'password', 'confirmPassword', 'agreeToTerms'] as const
type Field = (typeof FIELDS)[number]
type TextField = Exclude<Field, 'agreeToTerms'>

const EMPTY: FormDemoValues = { name: '', email: '', password: '', confirmPassword: '', agreeToTerms: false }

/** The simulated request, as long as the Expo screen's. */
const SUBMIT_DELAY_MS = 1500

const FEATURES = ['blur', 'strength', 'match', 'email', 'required', 'messages'] as const

export function FormDemoPage() {
  const { t } = useTranslation()

  return (
    <div className={styles.screen} data-testid="form-demo-page">
      <div className={styles.content}>
        <div className={styles.header}>
          <Text as="h2" size="xl" weight="bold" className={styles.title}>
            {t('web.form-demo.heading')}
          </Text>
          <Text size="base" tone="dim">
            {t('web.form-demo.description')}
          </Text>
        </div>
        <DemoForm />
        <Features />
      </div>
    </div>
  )
}

/** Builds localized form demo validation messages from `t`. */
function useFormDemoMessages(): FormDemoMessages {
  const { t } = useTranslation()
  return useMemo(() => ({
    nameRequired: t('errors.nameRequired'),
    nameTooShort: t('errors.nameTooShort'),
    emailRequired: t('errors.emailRequired'),
    invalidEmail: t('errors.invalidEmail'),
    passwordRequired: t('errors.passwordRequired'),
    passwordNeeds: (rules: readonly PasswordRule[]) =>
      t('web.form-demo.passwordNeeds', {
        needs: rules.map(rule => t(`web.form-demo.rules.${rule}`)).join(', '),
      }),
    confirmPasswordRequired: t('errors.confirmPasswordRequired'),
    passwordMismatch: t('errors.passwordMismatch'),
    termsRequired: t('web.form-demo.termsRequired'),
  }), [t])
}

function DemoForm() {
  const { t } = useTranslation()
  const messages = useFormDemoMessages()
  const schema = useMemo(() => createFormDemoSchema(messages), [messages])
  const baseId = useId()
  const idOf = (field: Field) => `${baseId}-${field}`
  const focusField = (field: Field) => document.getElementById(idOf(field))?.focus()
  const [pending, setPending] = useState(false)

  const { register, control, handleSubmit, reset, getValues, trigger, formState: { errors } } = useForm<FormDemoValues>({
    resolver: zodResolver(schema),
    mode: 'onTouched',
    reValidateMode: 'onChange',
    shouldFocusError: false,
    defaultValues: EMPTY,
  })
  const password = useWatch({ control, name: 'password' })
  const strength = password === '' ? undefined : passwordStrength(password)

  const focusFirstError = (invalid: Partial<Record<Field, unknown>>) => {
    notify.error(t('web.form-demo.fixErrors'), { duration: 3000 })
    const first = FIELDS.find(field => invalid[field] !== undefined)
    if (first !== undefined) focusField(first)
  }

  const submit = handleSubmit(async ({ name }) => {
    setPending(true)
    await new Promise(resolve => setTimeout(resolve, SUBMIT_DELAY_MS))
    setPending(false)
    notify.success(t('web.form-demo.submitted'), {
      messages: [t('web.form-demo.welcome', { name }), t('web.form-demo.accountCreated')],
      duration: 4000,
    })
    reset(EMPTY)
  }, focusFirstError)

  /** Enter moves to `next` while it is empty, and submits once it is filled. */
  const nextOnEnter = (next: TextField) => (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
    if (getValues(next) !== '') return
    event.preventDefault()
    focusField(next)
  }

  return (
    <form method="post" noValidate onSubmit={submit} aria-busy={pending || undefined} className={styles.form} data-testid="form-demo-form">
      <TextInput
        {...register('name')}
        id={idOf('name')}
        label={t('web.form-demo.fullName')}
        placeholder={t('web.form-demo.namePlaceholder')}
        autoComplete="name"
        autoCapitalize="words"
        enterKeyHint="next"
        onKeyDown={nextOnEnter('email')}
        aria-required
        readOnly={pending}
        errorText={errors.name?.message}
        data-testid="form-demo-name"
      />
      <TextInput
        {...register('email')}
        id={idOf('email')}
        type="email"
        inputMode="email"
        label={t('auth.email')}
        placeholder={t('web.form-demo.emailPlaceholder')}
        autoComplete="email"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="next"
        onKeyDown={nextOnEnter('password')}
        aria-required
        readOnly={pending}
        errorText={errors.email?.message}
        data-testid="form-demo-email"
      />
      <TextInput
        {...register('password', {
          onChange: () => {
            if (errors.confirmPassword !== undefined && getValues('confirmPassword') !== '') void trigger('confirmPassword')
          },
        })}
        id={idOf('password')}
        type="password"
        label={t('auth.password')}
        placeholder={t('web.form-demo.passwordPlaceholder')}
        autoComplete="new-password"
        enterKeyHint="next"
        onKeyDown={nextOnEnter('confirmPassword')}
        aria-required
        readOnly={pending}
        helperText={strength !== undefined ? <StrengthMeter strength={strength} /> : undefined}
        errorText={errors.password === undefined
          ? undefined
          : (
              <>
                {strength !== undefined && <StrengthMeter strength={strength} spoken={false} />}
                <span className={styles.line}>{errors.password.message}</span>
              </>
            )}
        data-testid="form-demo-password"
      />
      <TextInput
        {...register('confirmPassword')}
        id={idOf('confirmPassword')}
        type="password"
        label={t('auth.confirmPassword')}
        placeholder={t('auth.confirmPasswordPlaceholder')}
        autoComplete="new-password"
        enterKeyHint="go"
        aria-required
        readOnly={pending}
        errorText={errors.confirmPassword?.message}
        data-testid="form-demo-confirm"
      />
      <Controller
        control={control}
        name="agreeToTerms"
        render={({ field, fieldState }) => (
          <Checkbox
            id={idOf('agreeToTerms')}
            name={field.name}
            checked={field.value}
            onCheckedChange={field.onChange}
            required
            disabled={pending}
            error={fieldState.error !== undefined}
            label={t('web.form-demo.terms')}
            description={fieldState.error === undefined
              ? undefined
              : (
                  <span role="alert" className={styles.error} data-testid="form-demo-terms-error">
                    {fieldState.error.message}
                  </span>
                )}
            className={styles.terms}
          />
        )}
      />

      <div className={styles.actions}>
        <Button preset="ghost" className={styles.reset} disabled={pending} onClick={() => reset(EMPTY)} data-testid="form-demo-reset">
          {t('web.form-demo.reset')}
        </Button>
        <Button type="submit" className={styles.submit} loading={pending} data-testid="form-demo-submit">
          {t('auth.createAccountButton')}
        </Button>
      </div>
      <p className="visually-hidden" role="status">
        {pending ? t('web.form-demo.submitting') : ''}
      </p>
    </form>
  )
}

const STRENGTH_CLASS: Record<PasswordStrength, string | undefined> = {
  weak: styles.weak,
  fair: styles.fair,
  good: styles.good,
  strong: styles.strong,
}

function StrengthMeter({ strength, spoken = true }: { strength: PasswordStrength; spoken?: boolean }) {
  const { t } = useTranslation()
  return (
    <span className={cx(styles.strength, STRENGTH_CLASS[strength])} data-testid="form-demo-strength">
      <span className={styles.track} aria-hidden>
        <span className={styles.fill} />
      </span>
      <span className={styles.strengthLabel}>
        <span aria-hidden>{t(`web.form-demo.strengths.${strength}`)}</span>
        {spoken && <span className="visually-hidden">{`${t('web.form-demo.strength', { level: t(`web.form-demo.strengths.${strength}`) })} `}</span>}
      </span>
    </span>
  )
}

function Features() {
  const { t } = useTranslation()
  const headingId = `${useId()}-features`
  return (
    <section aria-labelledby={headingId} className={styles.features}>
      <Text as="h2" size="lg" weight="bold" id={headingId} className={styles.featuresTitle}>
        {t('web.form-demo.features')}
      </Text>
      <ul className={styles.featureList}>
        {FEATURES.map(feature => (
          <Text key={feature} as="li" size="base" tone="dim">
            {`• ${t(`web.form-demo.featureList.${feature}`)}`}
          </Text>
        ))}
      </ul>
    </section>
  )
}
