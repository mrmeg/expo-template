/** Ask for a password reset code, and the "check your email" screen after it, as the Expo app's `ForgotPasswordForm`. */
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { validateEmail } from '@/client/features/auth/components/validators'

import { Button, Text, TextInput } from '@mrmeg/web-ui'

import { AuthForm } from './AuthForm'
import { EMAIL_INPUT, rule, useTranslate } from './fields'

export interface ForgotPasswordFormProps {
  onSubmit: (email: string) => Promise<void>
  onBack?: () => void
  loading?: boolean
  error?: string
  success?: boolean
  focusOnMount?: boolean
}

export function ForgotPasswordForm({ onSubmit, onBack, loading = false, error, success = false, focusOnMount }: ForgotPasswordFormProps) {
  const { t } = useTranslation()
  const tr = useTranslate()
  const [submittedEmail, setSubmittedEmail] = useState('')
  const { register, handleSubmit, formState: { errors } } = useForm<{ email: string }>({
    // Checked on submit, then as the visitor types. Not on blur: an error line that appears on
    // mousedown pushes the submit button out from under the pointer, and the click is lost.
    mode: 'onSubmit',
    reValidateMode: 'onChange',
    defaultValues: { email: '' },
  })

  const submit = handleSubmit(async ({ email }) => {
    setSubmittedEmail(email)
    await onSubmit(email)
  })

  if (success) {
    return (
      <AuthForm
        key="sent"
        title={t('auth.checkYourEmail')}
        description={t('auth.resetCodeSentDescription', { email: submittedEmail })}
        focusOnMount
        data-testid="forgot-password-sent"
      >
        <Text tone="dim">{t('auth.didntReceiveEmail')}</Text>
        <Button preset="outline" size="lg" fullWidth onClick={onBack}>
          {t('auth.backToSignIn')}
        </Button>
      </AuthForm>
    )
  }

  return (
    <AuthForm
      title={t('auth.forgotPasswordTitle')}
      description={t('auth.forgotPasswordDescription')}
      error={error}
      onSubmit={submit}
      focusOnMount={focusOnMount}
      data-testid="forgot-password-form"
      footer={onBack !== undefined ? <Button preset="link" onClick={onBack} disabled={loading}>{t('auth.backToSignIn')}</Button> : null}
    >
      <TextInput
        {...register('email', rule(value => validateEmail(value, tr)))}
        {...EMAIL_INPUT}
        label={t('auth.email')}
        placeholder={t('auth.emailPlaceholder')}
        autoComplete="username"
        enterKeyHint="send"
        required
        readOnly={loading}
        errorText={errors.email?.message}
        data-testid="forgot-password-email-input"
      />
      <Button type="submit" size="lg" fullWidth loading={loading} data-testid="forgot-password-submit-button">
        {t('auth.sendResetCode')}
      </Button>
    </AuthForm>
  )
}
