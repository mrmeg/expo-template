/**
 * Collect an emailed code: the sign-up confirmation (6 digits) or the email
 * sign-in code (8), as the Expo app's `VerifyEmailForm` does, with its resend
 * cooldown and "Wrong email? Change it".
 */
import { useEffect, useState, type ChangeEvent } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { Button, TextInput } from '~/kit'

import { AuthForm, AuthPrompt } from './AuthForm'
import styles from './AuthForm.module.css'
import { CODE_INPUT, rule, useTranslate } from './fields'
import { CONFIRMATION_CODE_LENGTH } from './useAuthFlow'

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

  const { register, handleSubmit, formState: { errors } } = useForm<{ code: string }>({
    // Checked on submit, then as the visitor types. Not on blur: an error line that appears on
    // mousedown pushes the submit button out from under the pointer, and the click is lost.
    mode: 'onSubmit',
    reValidateMode: 'onChange',
    defaultValues: { code: '' },
  })

  // The Expo form's check: every digit present, and nothing but digits.
  const codeField = register('code', rule((value) => {
    if (value.length !== codeLength) return tr('auth.enterAllDigits', { count: codeLength })
    if (!/^\d+$/.test(value)) return tr('auth.codeDigitsOnly')
    return ''
  }))

  /** Digits only, cut to the code's length, whether typed, pasted or filled from the keyboard's suggestion. */
  const onChange = (event: ChangeEvent<HTMLInputElement>) => {
    const normalized = event.target.value.replace(/[^0-9]/g, '').slice(0, codeLength)
    if (normalized !== event.target.value) event.target.value = normalized
    void codeField.onChange(event)
  }

  const submit = handleSubmit(async ({ code }) => {
    await onVerify(code)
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
      onSubmit={submit}
      focusOnMount={focusOnMount}
      data-testid="verify-code-form"
      footer={onBack !== undefined ? <Button preset="link" onClick={onBack} disabled={loading}>{t('auth.backToSignIn')}</Button> : null}
    >
      <TextInput
        {...codeField}
        {...CODE_INPUT}
        onChange={onChange}
        maxLength={codeLength}
        label={t('auth.verificationCode')}
        placeholder={t('auth.enterDigitCode', { count: codeLength })}
        enterKeyHint="go"
        readOnly={loading}
        errorText={errors.code?.message}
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
