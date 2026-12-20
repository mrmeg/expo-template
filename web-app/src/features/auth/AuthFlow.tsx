/**
 * The signed-out Profile page: the Expo app's `AuthScreen` for the DOM. The
 * mark and the app's name above one form at a time; which form, and what it
 * carries to the next, is `useAuthFlow`.
 */
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { getAppName } from '@/client/lib/identity'
import mark from '@/assets/brand/mark.svg?url'

import { Text } from '@mrmeg/web-ui'

import styles from './AuthFlow.module.css'
import { flowMessage, useTranslate } from './fields'
import { ForgotPasswordForm } from './ForgotPasswordForm'
import { ResetPasswordForm } from './ResetPasswordForm'
import { SignInForm } from './SignInForm'
import { SignUpForm } from './SignUpForm'
import { EMAIL_OTP_CODE_LENGTH, useAuthFlow, type AuthView, type UseAuthFlowOptions } from '@/client/features/auth/hooks/useAuthFlow'
import { VerifyCodeForm } from './VerifyCodeForm'

export function AuthFlow(options: UseAuthFlowOptions) {
  const flow = useAuthFlow(options)
  const { state } = flow
  const { view } = state

  // Focus follows the flow from the second view on; the first one leaves focus where the visitor put it.
  const [shownView, setShownView] = useState<AuthView>(view)
  const [moved, setMoved] = useState(false)
  if (view !== shownView) {
    setShownView(view)
    setMoved(true)
  }

  return (
    <div className={styles.flow} data-testid="auth-flow">
      <div className={styles.brand}>
        <img src={mark} alt="" width={56} height={56} className={styles.mark} />
        {/* The Expo screen tints the name with the link color; here the links below carry the one accent. */}
        <Text family="serif" size="xl">{getAppName()}</Text>
      </div>
      <AuthViewForm key={view} flow={flow} focusOnMount={moved} />
    </div>
  )
}

function AuthViewForm({ flow, focusOnMount }: { flow: ReturnType<typeof useAuthFlow>; focusOnMount: boolean }) {
  const { t } = useTranslation()
  const tr = useTranslate()
  const { state, busy, socialProviders } = flow
  const error = flowMessage(tr, state.error)
  const pendingDescription = state.socialPending ? t('auth.socialSignInPending') : undefined

  switch (state.view) {
    case 'sign-in':
      return (
        <SignInForm
          onSignIn={flow.signIn}
          onEmailCodeSignIn={flow.continueWithEmail}
          onForgotPassword={flow.goToForgotPassword}
          onSignUp={flow.goToSignUp}
          onSocialSignIn={provider => void flow.socialSignIn(provider)}
          busy={busy}
          error={error}
          description={pendingDescription}
          socialProviders={socialProviders}
          focusOnMount={focusOnMount}
        />
      )
    case 'sign-up':
      return (
        <SignUpForm
          onSignUp={flow.signUp}
          onPasswordlessSignUp={flow.passwordlessSignUp}
          onSignIn={flow.goToSignIn}
          onSocialSignUp={provider => void flow.socialSignIn(provider)}
          busy={busy}
          error={error}
          description={pendingDescription}
          socialProviders={socialProviders}
          focusOnMount={focusOnMount}
        />
      )
    case 'confirm-sign-in-code':
      return (
        <VerifyCodeForm
          email={state.pendingEmail}
          codeLength={EMAIL_OTP_CODE_LENGTH}
          onVerify={flow.confirmSignInCode}
          onResendCode={flow.resendSignInCode}
          onBack={flow.goToSignIn}
          loading={state.loading}
          resending={state.resending}
          error={error}
          title={t('auth.checkEmailForCode')}
          description={t('auth.checkEmailForCodeDescription', { email: state.pendingEmail })}
          submitLabel={t('auth.signInWithCodeButton')}
          focusOnMount={focusOnMount}
        />
      )
    case 'verify-email': {
      const beforeReset = state.postVerifyDestination === 'forgot-password'
      return (
        <VerifyCodeForm
          email={state.pendingEmail}
          onVerify={flow.verify}
          onResendCode={flow.resendCode}
          onBack={beforeReset ? flow.goToForgotPassword : flow.goToSignIn}
          onChangeEmail={beforeReset ? undefined : flow.goToChangeEmail}
          loading={state.loading}
          resending={state.resending}
          error={error}
          title={beforeReset ? t('web.auth.verifyFirstTitle') : undefined}
          description={beforeReset ? t('web.auth.verifyFirstDescription') : undefined}
          focusOnMount={focusOnMount}
        />
      )
    }
    case 'forgot-password':
      return (
        <ForgotPasswordForm
          onSubmit={flow.forgotPassword}
          onBack={flow.goToSignIn}
          loading={state.loading}
          error={error}
          success={state.forgotPasswordSuccess}
          focusOnMount={focusOnMount}
        />
      )
    case 'reset-password':
      return (
        <ResetPasswordForm
          onSubmit={flow.resetPassword}
          onBack={flow.goToSignIn}
          loading={state.loading}
          error={error}
          success={state.resetPasswordSuccess}
          description={t('web.auth.resetDescription', { email: state.pendingEmail })}
          focusOnMount={focusOnMount}
        />
      )
  }
}
