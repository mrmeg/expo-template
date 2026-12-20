/**
 * Sign in, as the Expo app's `SignInForm` lays it out: with the email-code
 * path available it leads with Continue (one field, which also creates the
 * account) and keeps the password behind "Use password instead".
 */
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { getSocialLabel, validateEmail, validatePassword } from '@/client/features/auth/components/validators'
import type { SocialAuthProviderName } from '@/client/features/auth/provider'

import { Button, TextInput } from '@mrmeg/web-ui'

import { AuthDivider, AuthForm, AuthPrompt } from './AuthForm'
import styles from './AuthForm.module.css'
import { EMAIL_INPUT, nextOnEnter, rule, useTranslate } from './fields'
import { SIGN_IN_PASSWORD_MIN } from '@/client/logic/auth/authFlow'

export interface SignInFormProps {
  onSignIn: (data: { email: string; password: string }) => Promise<void>
  /** The passwordless path. Providing it leads with the code layout. */
  onEmailCodeSignIn?: (data: { email: string }) => Promise<void>
  onForgotPassword?: () => void
  onSignUp?: () => void
  onSocialSignIn?: (provider: SocialAuthProviderName) => void
  busy?: boolean
  error?: string
  description?: string
  socialProviders?: readonly SocialAuthProviderName[]
  focusOnMount?: boolean
}

interface Values {
  email: string
  password: string
}

export function SignInForm({
  onSignIn,
  onEmailCodeSignIn,
  onForgotPassword,
  onSignUp,
  onSocialSignIn,
  busy = false,
  error,
  description,
  socialProviders = [],
  focusOnMount,
}: SignInFormProps) {
  const { t } = useTranslation()
  const tr = useTranslate()
  const [usePassword, setUsePassword] = useState(onEmailCodeSignIn === undefined)
  const showPassword = usePassword || onEmailCodeSignIn === undefined

  // `shouldUnregister`: a hidden password field neither validates nor submits.
  const { register, handleSubmit, getValues, setFocus, formState: { errors } } = useForm<Values>({
    // Checked on submit, then as the visitor types. Not on blur: an error line that appears on
    // mousedown pushes the submit button out from under the pointer, and the click is lost.
    mode: 'onSubmit',
    reValidateMode: 'onChange',
    shouldUnregister: true,
    defaultValues: { email: '', password: '' },
  })

  const submit = handleSubmit(async ({ email, password }) => {
    if (showPassword) await onSignIn({ email, password })
    else await onEmailCodeSignIn?.({ email })
  })

  return (
    <AuthForm
      title={t('auth.signInTitle')}
      description={description ?? (showPassword ? t('auth.signInDescription') : t('auth.signInWithCodeDescription'))}
      error={error}
      onSubmit={submit}
      focusOnMount={focusOnMount}
      data-testid="sign-in-form"
      footer={
        // In code mode Continue already creates accounts; sign-up stays reachable through the password layout.
        onSignUp !== undefined && showPassword
          ? (
              <AuthPrompt>
                {t('auth.noAccount')}
                <Button preset="link" onClick={onSignUp} disabled={busy}>{t('auth.signUp')}</Button>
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
        enterKeyHint={showPassword ? 'next' : 'go'}
        onKeyDown={showPassword ? nextOnEnter('password', { getValues, setFocus }) : undefined}
        required
        readOnly={busy}
        errorText={errors.email?.message}
        data-testid="sign-in-email-input"
      />

      {showPassword && (
        <div className={styles.stack}>
          <TextInput
            {...register('password', rule(value => validatePassword(value, tr, SIGN_IN_PASSWORD_MIN)))}
            secure
            showLabel={t('web.auth.showPassword')}
            hideLabel={t('web.auth.hidePassword')}
            label={t('auth.password')}
            placeholder={t('auth.passwordPlaceholder')}
            autoComplete="current-password"
            enterKeyHint="go"
            required
            readOnly={busy}
            errorText={errors.password?.message}
            data-testid="sign-in-password-input"
          />
          {onForgotPassword !== undefined && (
            <Button preset="link" className={styles.end} onClick={onForgotPassword} disabled={busy}>
              {t('auth.forgotPassword')}
            </Button>
          )}
        </div>
      )}

      <Button type="submit" size="lg" fullWidth loading={busy} data-testid={showPassword ? 'sign-in-submit-button' : 'sign-in-email-code-button'}>
        {showPassword ? t('auth.signIn') : t('auth.continueWithEmail')}
      </Button>

      {onEmailCodeSignIn !== undefined && (
        <Button
          preset="link"
          className={styles.center}
          onClick={() => setUsePassword(current => !current)}
          disabled={busy}
          data-testid={usePassword ? 'sign-in-use-code-button' : 'sign-in-use-password-button'}
        >
          {usePassword ? t('auth.useEmailCodeInstead') : t('auth.usePasswordInstead')}
        </Button>
      )}

      {socialProviders.length > 0 && (
        <>
          <AuthDivider label={t('auth.or')} />
          <div className={styles.stack}>
            {socialProviders.map(provider => (
              <Button
                key={provider}
                preset="outline"
                size="lg"
                fullWidth
                disabled={busy}
                onClick={() => onSocialSignIn?.(provider)}
                data-testid={`sign-in-social-${provider}-button`}
              >
                {getSocialLabel(provider, tr)}
              </Button>
            ))}
          </div>
        </>
      )}
    </AuthForm>
  )
}
