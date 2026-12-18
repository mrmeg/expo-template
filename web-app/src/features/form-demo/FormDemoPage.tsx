/**
 * `/form-demo`: the Expo app's form validation demo
 * (`app/(main)/(demos)/form-demo.tsx`) on the web kit, with react-hook-form and
 * zod. The same five fields, rules and messages (`schema.ts`), flat on the
 * page with no card around them.
 *
 * Where the browser does it differently:
 * - The form is checked when it is submitted, then again as the visitor types,
 *   as the web app's auth forms are. Not on blur, as the Expo screen does: an
 *   error line that appears on mousedown pushes the controls below it down, and
 *   the click that caused the blur lands beside its target.
 * - A submit with errors moves focus to the first field to fix, and every
 *   error sits under its field, tied to it (`aria-describedby`) and announced.
 * - Enter in a field moves to the next one while that one is empty, and
 *   submits from the last.
 * - The simulated request (1.5 seconds, as on the Expo screen) shows the
 *   button's spinner and makes the fields read-only. Success replaces the form
 *   with a message that says nothing was sent, and focus moves to it; the Expo
 *   screen shows a toast and empties the form.
 * - The password's rules show under it before anything is typed, and the
 *   strength word stays in the text color while the bar takes the level's
 *   color: amber text on white is too faint to read.
 * - `noValidate`, so the browser's own bubbles never show (the checkbox's
 *   primitive puts a hidden input in the form), and `method="post"`, so a
 *   press before the page hydrates cannot put the password in the URL.
 */
import { zodResolver } from '@hookform/resolvers/zod'
import { useCallback, useEffect, useId, useMemo, useState, type KeyboardEvent } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { Button, Checkbox, cx, Icon, Page, PageHeader, Text, TextInput } from '~/kit'

import styles from './FormDemoPage.module.css'
import { createFormDemoSchema, passwordStrength, type FormDemoValues, type PasswordStrength } from './schema'

/** The fields in the page's order: a submit with errors focuses the first that has one. */
const FIELDS = ['name', 'email', 'password', 'confirmPassword', 'agreeToTerms'] as const
type Field = (typeof FIELDS)[number]
type TextField = Exclude<Field, 'agreeToTerms'>

const EMPTY: FormDemoValues = { name: '', email: '', password: '', confirmPassword: '', agreeToTerms: false }

/** The simulated request, as long as the Expo screen's. */
const SUBMIT_DELAY_MS = 1500

const FEATURES = ['timing', 'focus', 'strength', 'match', 'email', 'required', 'messages'] as const

export function FormDemoPage() {
  const { t } = useTranslation()
  // The name the last submit was made with; set, the page shows the success state instead of the form.
  const [submittedName, setSubmittedName] = useState<string | null>(null)
  // Back from the success state: focus the first field. Not on the page's first load.
  const [restarted, setRestarted] = useState(false)

  return (
    <Page width="narrow" data-testid="form-demo-page">
      <PageHeader title={t('web.form-demo.title')} description={t('web.form-demo.description')} />
      {submittedName === null
        ? <DemoForm focusOnMount={restarted} onSubmitted={setSubmittedName} />
        : (
            <Submitted
              name={submittedName}
              onStartOver={() => {
                setRestarted(true)
                setSubmittedName(null)
              }}
            />
          )}
      <Features />
    </Page>
  )
}

/** `t`, narrowed to what the schema takes. */
function useTranslate() {
  const { t } = useTranslation()
  return useCallback((key: string, options?: Record<string, unknown>) => String(options === undefined ? t(key) : t(key, options)), [t])
}

function DemoForm({ focusOnMount, onSubmitted }: { focusOnMount: boolean; onSubmitted: (name: string) => void }) {
  const { t } = useTranslation()
  const translate = useTranslate()
  const schema = useMemo(() => createFormDemoSchema(translate), [translate])
  const baseId = useId()
  const idOf = (field: Field) => `${baseId}-${field}`
  // Focused here, not with the form's `setFocus`, which waits a task: keys typed in between would land in the old field.
  const focusField = (field: Field) => document.getElementById(idOf(field))?.focus()
  // The simulated request. Not the form's `isSubmitting`, which is also true while a failing submit is checked.
  const [pending, setPending] = useState(false)

  const { register, control, handleSubmit, reset, getValues, trigger, formState: { errors } } = useForm<FormDemoValues>({
    resolver: zodResolver(schema),
    mode: 'onSubmit',
    reValidateMode: 'onChange',
    // The checkbox takes no ref, so the form could not focus it: `focusFirstError` does, for every field.
    shouldFocusError: false,
    defaultValues: EMPTY,
  })
  const password = useWatch({ control, name: 'password' })
  const strength = password === '' ? undefined : passwordStrength(password)

  useEffect(() => {
    if (focusOnMount) document.getElementById(`${baseId}-name`)?.focus()
  }, [focusOnMount, baseId])

  const focusFirstError = (invalid: Partial<Record<Field, unknown>>) => {
    const first = FIELDS.find(field => invalid[field] !== undefined)
    if (first !== undefined) focusField(first)
  }

  const submit = handleSubmit(async ({ name }) => {
    setPending(true)
    await new Promise(resolve => setTimeout(resolve, SUBMIT_DELAY_MS))
    onSubmitted(name)
  }, focusFirstError)

  /** Enter moves to `next` while it is empty, and submits once it is filled (a password manager fills both). */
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
        placeholder={t('auth.namePlaceholder')}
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
        placeholder={t('auth.emailPlaceholder')}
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
          // A confirmation already marked wrong is checked again as the password changes.
          onChange: () => {
            if (errors.confirmPassword !== undefined && getValues('confirmPassword') !== '') void trigger('confirmPassword')
          },
        })}
        id={idOf('password')}
        secure
        showLabel={t('web.form-demo.showPassword')}
        hideLabel={t('web.form-demo.hidePassword')}
        label={t('auth.password')}
        placeholder={t('web.form-demo.passwordPlaceholder')}
        autoComplete="new-password"
        enterKeyHint="next"
        onKeyDown={nextOnEnter('confirmPassword')}
        aria-required
        readOnly={pending}
        helperText={(
          <>
            {strength !== undefined && <StrengthMeter strength={strength} />}
            <span className={styles.line}>{t('web.form-demo.passwordHint')}</span>
          </>
        )}
        // The error takes the helper's place, so the bar comes along, above the message, as on the Expo screen.
        // Unspoken there: the message already says what the password lacks.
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
        secure
        showLabel={t('web.form-demo.showPassword')}
        hideLabel={t('web.form-demo.hidePassword')}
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
            // The kit's checkbox has no error slot: its description is the one text it ties to the box.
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

/**
 * Drawn inside the field's helper or error line, which the field names as its
 * description. Spans only: the line is a `<p>`. `spoken` adds the level as a
 * sentence for a screen reader; the bar and the word are hidden from it.
 */
function StrengthMeter({ strength, spoken = true }: { strength: PasswordStrength; spoken?: boolean }) {
  const { t } = useTranslation()
  return (
    <span className={cx(styles.strength, STRENGTH_CLASS[strength])} data-testid="form-demo-strength">
      <span className={styles.track} aria-hidden>
        <span className={styles.fill} />
      </span>
      {/* The word for the eye; a sentence for the field's description, so it does not run into the rules after it. */}
      <span className={styles.strengthLabel}>
        <span aria-hidden>{t(`web.form-demo.strengths.${strength}`)}</span>
        {spoken && <span className="visually-hidden">{`${t('web.form-demo.strength', { level: t(`web.form-demo.strengths.${strength}`) })} `}</span>}
      </span>
    </span>
  )
}

function Submitted({ name, onStartOver }: { name: string; onStartOver: () => void }) {
  const { t } = useTranslation()
  const headingId = `${useId()}-heading`

  // The form that held focus is gone: the message takes it, so a screen reader reads it next.
  useEffect(() => {
    document.getElementById(headingId)?.focus()
  }, [headingId])

  return (
    <section aria-labelledby={headingId} className={styles.submitted} data-testid="form-demo-success">
      <Icon name="circle-check-big" size={32} className={styles.successIcon} />
      <Text as="h2" semantic="heading" id={headingId} tabIndex={-1} className={styles.successHeading}>
        {t('web.form-demo.submitted')}
      </Text>
      <Text>{t('web.form-demo.welcome', { name })}</Text>
      <Text tone="dim">{t('web.form-demo.demoNote')}</Text>
      <Button preset="outline" className={styles.startOver} onClick={onStartOver} data-testid="form-demo-start-over">
        {t('web.form-demo.startOver')}
      </Button>
    </section>
  )
}

function Features() {
  const { t } = useTranslation()
  const headingId = `${useId()}-features`
  return (
    <section aria-labelledby={headingId} className={styles.features}>
      <Text as="h2" semantic="subheading" id={headingId}>
        {t('web.form-demo.features')}
      </Text>
      <ul className={styles.featureList}>
        {FEATURES.map(feature => (
          <Text key={feature} as="li" tone="dim">
            {t(`web.form-demo.featureList.${feature}`)}
          </Text>
        ))}
      </ul>
    </section>
  )
}
