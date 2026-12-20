/**
 * Collect an emailed code: the sign-up confirmation (6 digits) or the email
 * sign-in code (8), as the Expo app's `VerifyEmailForm` does, with its resend
 * cooldown and "Wrong email? Change it". The code is one cell per digit
 * (`CodeField`), where the Expo form has one text field.
 */
import { useEffect, useState } from 'react'
import { useController, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { Button } from '@mrmeg/web-ui'

import { AuthForm, AuthPrompt } from './AuthForm'
import styles from './AuthForm.module.css'
import { CodeField } from './CodeField'
import { rule, useTranslate } from './fields'
import { CONFIRMATION_CODE_LENGTH } from '@/client/logic/auth/authFlow'

export interface VerifyCodeFormProps {
  email: string
  onVerify: (code: string) => Promise<void>
  onResendCode?: () => Promise<void>
  onBack?: () => void
  onChangeEmail?: () => void
  loading?: boolean
  resending?: boolean
  error?: string
  codeLength?: number
  title?: string
  description?: string
  /** Defaults to "Verify email"; the sign-in code flow says "Sign in", since the code is the credential. */
  submitLabel?: string
  /** Seconds before another code can be asked for. */
  resendCooldown?: number
  focusOnMount?: boolean
}

export function VerifyCodeForm({
  email,
  onVerify,
  onResendCode,
  onBack,
  onChangeEmail,
  loading = false,
  resending = false,
  error,
  codeLength = CONFIRMATION_CODE_LENGTH,
  title,
  description,
  submitLabel,
  resendCooldown = 60,
  focusOnMount,
}: VerifyCodeFormProps) {
  const { t } = useTranslation()
  const tr = useTranslate()
  const [cooldown, setCooldown] = useState(0)

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = setTimeout(() => setCooldown(previous => previous - 1), 1000)
    return () => clearTimeout(timer)
  }, [cooldown])

  const { control, handleSubmit } = useForm<{ code: string }>({
    // Checked on submit, then as the visitor types. Not on blur: an error line that appears on
    // mousedown pushes the submit button out from under the pointer, and the click is lost.
    mode: 'onSubmit',
    reValidateMode: 'onChange',
    defaultValues: { code: '' },
  })

  // The Expo form's check: every digit present, and nothing but digits (the cells already take digits only).
  const code = useController({
    control,
    name: 'code',
    rules: rule((value) => {
      if (value.length !== codeLength) return tr('auth.enterAllDigits', { count: codeLength })
      if (!/^\d+$/.test(value)) return tr('auth.codeDigitsOnly')
      return ''
    }),
  })

  const submit = handleSubmit(async ({ code: value }) => {
    await onVerify(value)
  })

  const resend = async () => {
    if (cooldown > 0) return
    await onResendCode?.()
    setCooldown(resendCooldown)
  }

  return (
    <AuthForm
      title={title ?? t('auth.verifyEmailTitle')}
      description={description ?? t('auth.verifyEmailDescription', { email })}
      error={error}
      // Enter in a cell submits through `requestSubmit()`, which a disabled submit button does not stop.
      onSubmit={event => (loading ? event.preventDefault() : void submit(event))}
      focusOnMount={focusOnMount}
      data-testid="verify-code-form"
      footer={onBack !== undefined ? <Button preset="link" onClick={onBack} disabled={loading}>{t('auth.backToSignIn')}</Button> : null}
    >
      <CodeField
        field={code.field}
        error={code.fieldState.error?.message}
        length={codeLength}
        label={t('auth.verificationCode')}
        disabled={loading}
        data-testid="verify-email-code-input"
      />

      <Button type="submit" size="lg" fullWidth loading={loading} data-testid="verify-email-submit-button">
        {submitLabel ?? t('auth.verifyEmailButton')}
      </Button>

      {onResendCode !== undefined && (
        <AuthPrompt>
          {t('auth.didntReceiveCode')}
          {cooldown > 0
            ? <span>{t('auth.resendIn', { count: cooldown })}</span>
            : (
                <Button preset="link" onClick={() => void resend()} disabled={loading || resending} data-testid="verify-email-resend-button">
                  {resending ? t('auth.sending') : t('auth.resendCodeLink')}
                </Button>
              )}
        </AuthPrompt>
      )}

      {onChangeEmail !== undefined && (
        <AuthPrompt>
          {t('auth.wrongEmail')}
          <Button preset="link" className={styles.center} onClick={onChangeEmail} disabled={loading}>
            {t('auth.changeIt')}
          </Button>
        </AuthPrompt>
      )}
    </AuthForm>
  )
}
