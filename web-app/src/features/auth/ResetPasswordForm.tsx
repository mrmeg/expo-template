/**
 * The reset code and a new password, as the Expo app's `ResetPasswordForm`.
 * The sign-in flow uses it after "Forgot password?", and the Profile page's
 * Change password dialog uses it for a signed-in account (`embedded`).
 *
 * The code is one cell per digit (`CodeField`), six of them: Cognito's and
 * Clerk's reset codes are both six digits. Enter in the cells, or the last
 * digit arriving, moves on to the new password while it is empty, as the Expo
 * form's "next" key does.
 */
import type { KeyboardEvent, ReactNode } from 'react'
import { useController, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { validateConfirmPassword, validatePassword } from '@/client/features/auth/components/validators'

import { Button, TextInput } from '@mrmeg/web-ui'

import { AuthForm } from './AuthForm'
import { CodeField } from './CodeField'
import { nextOnEnter, rule, useTranslate } from './fields'
import { CONFIRMATION_CODE_LENGTH, NEW_PASSWORD_MIN } from '@/client/logic/auth/authFlow'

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
  /**
   * Inside a dialog: no title, description or back link of its own. The
   * dialog's title names the form (`labelledBy`), `actions` (a footer with the
   * submit button) replace the full-width submit, and the first code cell
   * takes focus on mount.
   */
  embedded?: { labelledBy: string; actions: ReactNode }
  'data-testid'?: string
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
  embedded,
  ...rest
}: ResetPasswordFormProps) {
  const { t } = useTranslation()
  const tr = useTranslate()
  const { control, register, handleSubmit, getValues, setFocus, trigger, formState: { errors } } = useForm<Values>({
    // Checked on submit, then as the visitor types. Not on blur: an error line that appears on
    // mousedown pushes the submit button out from under the pointer, and the click is lost.
    mode: 'onSubmit',
    reValidateMode: 'onChange',
    defaultValues: { code: '', newPassword: '', confirmPassword: '' },
  })

  // Before any `register` below, so the code is the first field checked when focusing an error.
  const code = useController({
    control,
    name: 'code',
    rules: rule((value) => {
      if (value === '') return tr('errors.codeRequired')
      if (value.length !== CONFIRMATION_CODE_LENGTH) return tr('auth.enterAllDigits', { count: CONFIRMATION_CODE_LENGTH })
      return ''
    }),
  })

  const submit = handleSubmit(async ({ code: value, newPassword }) => {
    await onSubmit({ code: value, newPassword })
  })

  /** On to the new password while it is empty; once it is filled, Enter submits as usual. */
  const toPassword = () => {
    if (getValues('newPassword') === '') setFocus('newPassword')
  }
  const onCodeKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing || getValues('newPassword') !== '') return
    // Ahead of the cells, which submit the form on Enter.
    event.preventDefault()
    event.stopPropagation()
    setFocus('newPassword')
  }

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
      title={embedded ? undefined : (title ?? t('auth.resetYourPassword'))}
      labelledBy={embedded?.labelledBy}
      description={embedded ? undefined : (description ?? t('auth.resetYourPasswordDescription'))}
      error={error}
      // Enter in a cell submits through `requestSubmit()`, which a disabled submit button does not stop.
      onSubmit={event => (loading ? event.preventDefault() : void submit(event))}
      focusOnMount={focusOnMount}
      titleAs={titleAs}
      data-testid={rest['data-testid'] ?? 'reset-password-form'}
      footer={!embedded && onBack !== undefined ? <Button preset="link" onClick={onBack} disabled={loading}>{backLabel ?? t('auth.backToSignIn')}</Button> : null}
    >
      <CodeField
        field={code.field}
        error={code.fieldState.error?.message}
        length={CONFIRMATION_CODE_LENGTH}
        label={t('auth.verificationCode')}
        required
        disabled={loading}
        autoFocus={embedded !== undefined}
        onFilled={toPassword}
        onKeyDownCapture={onCodeKeyDown}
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
      {embedded
        ? embedded.actions
        : (
            <Button type="submit" size="lg" fullWidth loading={loading} data-testid="reset-password-submit-button">
              {t('auth.resetPasswordButton')}
            </Button>
          )}
    </AuthForm>
  )
}
