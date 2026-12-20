/**
 * Create an account, as the Expo app's `SignUpForm` does under `AuthScreen`
 * (no name field): with the passwordless path available it leads with the
 * email alone and keeps the password fields behind "Add a password".
 */
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import {
  getSocialLabel,
  validateConfirmPassword,
  validateEmail,
  validatePassword,
} from '@/client/features/auth/components/validators'
import type { SocialAuthProviderName } from '@/client/features/auth/provider'

import { Button, TextInput } from '@mrmeg/web-ui'

import { AuthDivider, AuthForm, AuthPrompt } from './AuthForm'
import styles from './AuthForm.module.css'
import { EMAIL_INPUT, nextOnEnter, rule, useTranslate } from './fields'
import { NEW_PASSWORD_MIN } from '@/client/logic/auth/authFlow'

export interface SignUpFormProps {
  onSignUp: (data: { email: string; password: string }) => Promise<void>
  /** The passwordless path. Providing it leads with the email-only layout. */
  onPasswordlessSignUp?: (data: { email: string }) => Promise<void>
  onSignIn?: () => void
  onSocialSignUp?: (provider: SocialAuthProviderName) => void
  busy?: boolean
  error?: string
  description?: string
  socialProviders?: readonly SocialAuthProviderName[]
  focusOnMount?: boolean
}

interface Values {
  email: string
  password: string
  confirmPassword: string
}

export function SignUpForm({
  onSignUp,
  onPasswordlessSignUp,
  onSignIn,
  onSocialSignUp,
  busy = false,
  error,
  description,
  socialProviders = [],
  focusOnMount,
}: SignUpFormProps) {
  const { t } = useTranslation()
  const tr = useTranslate()
  const [usePassword, setUsePassword] = useState(onPasswordlessSignUp === undefined)
  const showPasswords = usePassword || onPasswordlessSignUp === undefined

  const { register, handleSubmit, getValues, setFocus, trigger, formState: { errors } } = useForm<Values>({
    // Checked on submit, then as the visitor types. Not on blur: an error line that appears on
    // mousedown pushes the submit button out from under the pointer, and the click is lost.
    mode: 'onSubmit',
    reValidateMode: 'onChange',
    shouldUnregister: true,
    defaultValues: { email: '', password: '', confirmPassword: '' },
  })

  const submit = handleSubmit(async ({ email, password }) => {
    if (showPasswords) await onSignUp({ email, password })
    else await onPasswordlessSignUp?.({ email })
  })

  return (
    <AuthForm
      title={t('auth.signUpTitle')}
      description={description ?? (showPasswords ? t('auth.signUpDescription') : t('auth.signUpWithoutPasswordDescription'))}
      error={error}
      onSubmit={submit}
      focusOnMount={focusOnMount}
      data-testid="sign-up-form"
      footer={
        onSignIn !== undefined
          ? (
              <AuthPrompt>
                {t('auth.hasAccount')}
                <Button preset="link" onClick={onSignIn} disabled={busy}>{t('auth.signIn')}</Button>
              </AuthPrompt>
            )
          : null
      }
    >
      <TextInput
        {...register('email', rule(value => validateEmail(value, tr)))}
        {...EMAIL_INPUT}
        label={t('auth.email')}
        placeholder={t('auth.emailPlaceholder')}
        autoComplete="username"
        enterKeyHint={showPasswords ? 'next' : 'go'}
        onKeyDown={showPasswords ? nextOnEnter('password', { getValues, setFocus }) : undefined}
        required
        readOnly={busy}
        errorText={errors.email?.message}
        data-testid="sign-up-email-input"
      />

      {showPasswords && (
        <>
          <TextInput
            {...register('password', {
              ...rule(value => validatePassword(value, tr, NEW_PASSWORD_MIN)),
              // Re-check a confirmation already marked wrong as the password changes.
              onChange: () => {
                if (getValues('confirmPassword') && errors.confirmPassword) void trigger('confirmPassword')
              },
            })}
            secure
            showLabel={t('web.auth.showPassword')}
            hideLabel={t('web.auth.hidePassword')}
            label={t('auth.password')}
            placeholder={t('auth.createPasswordPlaceholder')}
            autoComplete="new-password"
            enterKeyHint="next"
            onKeyDown={nextOnEnter('confirmPassword', { getValues, setFocus })}
            required
            readOnly={busy}
            errorText={errors.password?.message}
            data-testid="sign-up-password-input"
          />
          <TextInput
            {...register('confirmPassword', rule(value => validateConfirmPassword(value, tr, getValues('password'))))}
            secure
            showLabel={t('web.auth.showPassword')}
            hideLabel={t('web.auth.hidePassword')}
            label={t('auth.confirmPassword')}
            placeholder={t('auth.confirmPasswordPlaceholder')}
            autoComplete="new-password"
            enterKeyHint="go"
            required
            readOnly={busy}
            errorText={errors.confirmPassword?.message}
            data-testid="sign-up-confirm-password-input"
          />
        </>
      )}

      <Button type="submit" size="lg" fullWidth loading={busy} data-testid={showPasswords ? 'sign-up-submit-button' : 'sign-up-passwordless-button'}>
        {showPasswords ? t('auth.createAccountButton') : t('auth.signUpWithoutPassword')}
      </Button>

      {onPasswordlessSignUp !== undefined && (
        <Button
          preset="link"
          className={styles.center}
          onClick={() => setUsePassword(current => !current)}
          disabled={busy}
          data-testid={usePassword ? 'sign-up-use-passwordless-button' : 'sign-up-add-password-button'}
        >
          {usePassword ? t('auth.signUpWithoutPasswordInstead') : t('auth.addAPassword')}
        </Button>
      )}

      {socialProviders.length > 0 && (
        <>
          <AuthDivider label={t('auth.or')} />
          <div className={styles.stack}>
            {socialProviders.map(provider => (
              <Button key={provider} preset="outline" size="lg" fullWidth disabled={busy} onClick={() => onSocialSignUp?.(provider)}>
                {getSocialLabel(provider, tr)}
              </Button>
            ))}
          </div>
        </>
      )}
    </AuthForm>
  )
}
