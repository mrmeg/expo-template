/**
 * The reset code and a new password, as the Expo app's `ResetPasswordForm`.
 * The sign-in flow uses it after "Forgot password?", and the Profile page's
 * Change password uses it for a signed-in account.
 */
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { validateConfirmPassword, validatePassword } from '@/client/features/auth/components/validators'

import { Button, TextInput } from '~/kit'

import { AuthForm } from './AuthForm'
import { CODE_INPUT, nextOnEnter, rule, useTranslate } from './fields'
import { NEW_PASSWORD_MIN } from './useAuthFlow'

export interface ResetPasswordFormProps {
  onSubmit: (params: { code: string; newPassword: string }) => Promise<void>
  onBack?: () => void
  /** The footer link's label. @default "Back to sign in" */
  backLabel?: string
  loading?: boolean
  error?: string
  success?: boolean
  title?: string
  description?: string
  minPasswordLength?: number
  focusOnMount?: boolean
  titleAs?: 'h1' | 'h2'
}

interface Values {
  code: string
  newPassword: string
  confirmPassword: string
}

export function ResetPasswordForm({
  onSubmit,
  onBack,
  backLabel,
  loading = false,
  error,
  success = false,
  title,
  description,
  minPasswordLength = NEW_PASSWORD_MIN,
  focusOnMount,
  titleAs,
}: ResetPasswordFormProps) {
  const { t } = useTranslation()
  const tr = useTranslate()
  const { register, handleSubmit, getValues, setFocus, trigger, formState: { errors } } = useForm<Values>({
    // Checked on submit, then as the visitor types. Not on blur: an error line that appears on
    // mousedown pushes the submit button out from under the pointer, and the click is lost.
    mode: 'onSubmit',
    reValidateMode: 'onChange',
    defaultValues: { code: '', newPassword: '', confirmPassword: '' },
  })

  const submit = handleSubmit(async ({ code, newPassword }) => {
    await onSubmit({ code, newPassword })
  })

  if (success) {
    return (
      <AuthForm
        key="done"
        title={t('auth.passwordResetSuccess')}
        description={t('auth.passwordResetSuccessDescription')}
        focusOnMount
        titleAs={titleAs}
        data-testid="reset-password-done"
      >
        <Button size="lg" fullWidth onClick={onBack}>
          {t('auth.signIn')}
        </Button>
      </AuthForm>
    )
  }

  return (
    <AuthForm
      title={title ?? t('auth.resetYourPassword')}
      description={description ?? t('auth.resetYourPasswordDescription')}
      error={error}
      onSubmit={submit}
      focusOnMount={focusOnMount}
      titleAs={titleAs}
      data-testid="reset-password-form"
      footer={onBack !== undefined ? <Button preset="link" onClick={onBack} disabled={loading}>{backLabel ?? t('auth.backToSignIn')}</Button> : null}
    >
      <TextInput
        {...register('code', rule(value => (value ? '' : tr('errors.codeRequired'))))}
        {...CODE_INPUT}
        label={t('auth.verificationCode')}
        placeholder={t('auth.verificationCodePlaceholder')}
        enterKeyHint="next"
        onKeyDown={nextOnEnter('newPassword', { getValues, setFocus })}
        required
        readOnly={loading}
        errorText={errors.code?.message}
        data-testid="reset-password-code-input"
      />
      <TextInput
        {...register('newPassword', {
          ...rule(value => validatePassword(value, tr, minPasswordLength)),
          onChange: () => {
            if (getValues('confirmPassword') && errors.confirmPassword) void trigger('confirmPassword')
          },
        })}
        secure
        showLabel={t('web.auth.showPassword')}
        hideLabel={t('web.auth.hidePassword')}
        label={t('auth.newPassword')}
        placeholder={t('auth.newPasswordPlaceholder')}
        autoComplete="new-password"
        enterKeyHint="next"
        onKeyDown={nextOnEnter('confirmPassword', { getValues, setFocus })}
        required
        readOnly={loading}
        helperText={t('auth.passwordMinLength', { count: minPasswordLength })}
        errorText={errors.newPassword?.message}
        data-testid="reset-password-password-input"
      />
      <TextInput
        {...register('confirmPassword', rule(value => validateConfirmPassword(value, tr, getValues('newPassword'))))}
        secure
        showLabel={t('web.auth.showPassword')}
        hideLabel={t('web.auth.hidePassword')}
        label={t('auth.confirmNewPassword')}
        placeholder={t('auth.confirmNewPasswordPlaceholder')}
        autoComplete="new-password"
        enterKeyHint="go"
        required
        readOnly={loading}
        errorText={errors.confirmPassword?.message}
        data-testid="reset-password-confirm-password-input"
      />
      <Button type="submit" size="lg" fullWidth loading={loading} data-testid="reset-password-submit-button">
        {t('auth.resetPasswordButton')}
      </Button>
    </AuthForm>
  )
}
