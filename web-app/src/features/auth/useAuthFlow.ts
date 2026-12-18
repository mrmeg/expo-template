/**
 * The sign-in flow's state and transitions: which form shows, what it carries
 * to the next one, and how each provider error reads.
 *
 * COPIED LOGIC, pending extraction. This is the handler half of the Expo
 * app's `client/features/auth/components/AuthScreen.tsx`, transition for
 * transition. That file draws with React Native (`View`, `expo-image`,
 * `SafeAreaView`), so the web build refuses it, and its logic cannot be
 * imported as it stands. This file holds no view and touches no DOM: it can
 * move to `client/features/auth/hooks/` unchanged (beside `useAuth`, which the
 * web app already imports) and become the one copy both apps use. Until then,
 * a change to the flow in `AuthScreen.tsx` has to be made here too.
 *
 * What it reuses unchanged: `useAuth` (every provider call), the auth store,
 * `getSocialAuthProviders` and `isAuthError`. Errors are returned as
 * translation keys with the provider's own message as the detail, where the
 * Expo screen writes `err.message || "fallback"`; the view shows the detail
 * when there is one.
 */
import { useEffect, useMemo, useState } from 'react'

import { useAuth } from '@/client/features/auth/hooks/useAuth'
import {
  getSocialAuthProviders,
  isAuthError,
  type AuthFlowResult,
  type SocialAuthProviderName,
} from '@/client/features/auth/provider'
import { useAuthStore } from '@/client/features/auth/stores/authStore'
import { logDev } from '@/client/lib/devtools'

export type AuthView =
  | 'sign-in'
  | 'sign-up'
  | 'forgot-password'
  | 'verify-email'
  | 'confirm-sign-in-code'
  | 'reset-password'

export type PostVerifyDestination = 'sign-in' | 'forgot-password'
/** The view a verify-email flow started from, which "Wrong email? Change it" returns to. */
type VerifyOrigin = 'sign-in' | 'sign-up'

/** A message for the form: a translation key, and the provider's own words when it gave some. */
export interface FlowError {
  key: string
  detail?: string
}

/** Cognito's email sign-in code (USER_AUTH + EMAIL_OTP) is 8 digits; the sign-up and reset codes are 6. */
export const EMAIL_OTP_CODE_LENGTH = 8
export const CONFIRMATION_CODE_LENGTH = 6
/** The Expo forms' minimums: sign-in accepts any existing password of 6 or more, new passwords need 8. */
export const SIGN_IN_PASSWORD_MIN = 6
export const NEW_PASSWORD_MIN = 8

export interface AuthFlowState {
  view: AuthView
  loading: boolean
  error: FlowError | null
  pendingEmail: string
  pendingPassword: string
  /**
   * The account being confirmed was created without a password, so there is no
   * password screen to fall back to once verification finishes: an email code
   * is the only way in. Set by the passwordless sign-up path only.
   */
  passwordlessSignUp: boolean
  forgotPasswordSuccess: boolean
  resetPasswordSuccess: boolean
  resending: boolean
  postVerifyDestination: PostVerifyDestination
  verifyOrigin: VerifyOrigin
  /** A federated redirect is in flight; the session arrives asynchronously. */
  socialPending: boolean
}

function initialState(view: AuthView): AuthFlowState {
  return {
    view,
    loading: false,
    error: null,
    pendingEmail: '',
    pendingPassword: '',
    passwordlessSignUp: false,
    forgotPasswordSuccess: false,
    resetPasswordSuccess: false,
    resending: false,
    postVerifyDestination: 'sign-in',
    verifyOrigin: 'sign-up',
    socialPending: false,
  }
}

const key = (name: string) => `web.auth.errors.${name}`

function messageOf(error: unknown): string | undefined {
  const message = error instanceof Error ? error.message : undefined
  return message === undefined || message === '' ? undefined : message
}

function codeOf(error: unknown): string {
  return isAuthError(error) ? error.code : 'unknown'
}

/** Copy for a failed sign-in code request, shared by every path that asks for one. */
function signInCodeRequestError(error: unknown): FlowError {
  const code = codeOf(error)
  if (code === 'userNotFound') return { key: key('userNotFound') }
  if (code === 'limitExceeded') return { key: key('limitExceeded') }
  if (code === 'unsupported') return { key: key('codesUnavailable'), detail: messageOf(error) }
  return { key: key('codeRequestFailed'), detail: messageOf(error) }
}

export interface UseAuthFlowOptions {
  initialView?: AuthView
  /** Called when a flow finishes signed in. The store flips to `authenticated` either way. */
  onAuthenticated?: () => void
}

export function useAuthFlow({ initialView = 'sign-in', onAuthenticated }: UseAuthFlowOptions = {}) {
  const {
    signIn,
    signInWithEmailCode,
    confirmSignInCode,
    signInWithProvider,
    signUp,
    confirmSignUp,
    resendCode,
    forgotPassword,
    resetPassword,
  } = useAuth()

  /** Env-derived and constant for the process: an empty list hides the social buttons. */
  const socialProviders = useMemo(() => getSocialAuthProviders(), [])

  const [state, setState] = useState<AuthFlowState>(() => initialState(initialView))
  const { pendingEmail, pendingPassword, passwordlessSignUp, postVerifyDestination, verifyOrigin } = state

  /** Every transition moves several fields at once, so patches merge into the latest state. */
  const update = (changes: Partial<AuthFlowState>) => {
    setState(current => ({ ...current, ...changes }))
  }

  /**
   * A redirect sign-in that fails after leaving the page comes back as a
   * `sessionExpired` provider event, which the store turns into an error
   * string: the only signal the flow gets. Adopt it and stop the pending state.
   */
  useEffect(
    () =>
      useAuthStore.subscribe((store, previous) => {
        const storeError = store.error
        if (!storeError || storeError === previous.error) return
        setState(current =>
          current.socialPending
            ? { ...current, socialPending: false, error: { key: 'auth.socialSignInFailed', detail: storeError } }
            : current,
        )
      }),
    [],
  )

  const resendVerificationCode = async (email: string) => {
    try {
      await resendCode(email)
    } catch (error) {
      logDev('Resend verification code error:', error)
    }
  }

  const handleSignIn = async (data: { email: string; password: string }) => {
    update({ loading: true, error: null })
    try {
      const result = await signIn(data)
      if (result.status === 'complete') {
        onAuthenticated?.()
      } else if (result.status === 'needsConfirmation') {
        update({ pendingEmail: data.email, pendingPassword: data.password, postVerifyDestination: 'sign-in', verifyOrigin: 'sign-in' })
        await resendVerificationCode(data.email)
        update({ view: 'verify-email' })
      }
    } catch (error) {
      const code = codeOf(error)
      // An unverified account: resend its code and collect it.
      if (code === 'userNotConfirmed') {
        update({ pendingEmail: data.email, pendingPassword: data.password, postVerifyDestination: 'sign-in', verifyOrigin: 'sign-in' })
        await resendVerificationCode(data.email)
        update({ view: 'verify-email' })
        return
      }
      if (code === 'incorrectCredentials') update({ error: { key: key('incorrectCredentials') } })
      else if (code === 'userNotFound') update({ error: { key: key('userNotFound') } })
      else update({ error: { key: key('signInFailed'), detail: messageOf(error) } })
    } finally {
      update({ loading: false })
    }
  }

  /** Request a sign-in code for a known account and move to the code view; throws on failure. */
  const requestSignInCode = async (email: string) => {
    const result = await signInWithEmailCode({ email })
    if (result.status === 'complete') {
      onAuthenticated?.()
      return
    }
    update({ pendingEmail: email, view: 'confirm-sign-in-code' })
  }

  /** Email-code sign-in for a known account: after a passwordless sign-up, and as Continue's fallback. */
  const handleEmailCodeSignIn = async ({ email }: { email: string }) => {
    update({ loading: true, error: null })
    try {
      await requestSignInCode(email)
    } catch (error) {
      update({ error: signInCodeRequestError(error) })
    } finally {
      update({ loading: false })
    }
  }

  /**
   * Continue for an address that already has an account. An account that was
   * never confirmed cannot take a sign-in code, so its confirmation code is
   * resent; confirming it then requests the sign-in code.
   */
  const continueWithExistingAccount = async (email: string) => {
    try {
      await requestSignInCode(email)
    } catch (error) {
      if (codeOf(error) === 'userNotConfirmed') {
        update({ pendingEmail: email, passwordlessSignUp: true, postVerifyDestination: 'sign-in', verifyOrigin: 'sign-in' })
        await resendVerificationCode(email)
        update({ view: 'verify-email' })
        return
      }
      update({ error: signInCodeRequestError(error) })
    }
  }

  /**
   * Where a successful `signUp` leads, shared by the sign-up form and Continue.
   * Passwordless accounts have no password view to land on, so they move on to
   * a sign-in code.
   */
  const finishSignUp = async (result: AuthFlowResult, email: string, passwordless: boolean) => {
    if (result.status === 'complete') {
      // `useAuth` re-read the session, so the store says whether sign-up made one.
      if (useAuthStore.getState().state === 'authenticated') onAuthenticated?.()
      else if (passwordless) await handleEmailCodeSignIn({ email })
      else update({ view: 'sign-in' })
    } else if (result.status === 'needsConfirmation') {
      update({ pendingEmail: email, postVerifyDestination: 'sign-in', view: 'verify-email' })
    }
  }

  /**
   * The sign-in view's Continue: sign-up first, sign-in on `userExists`. A
   * Cognito pool hides whether a user exists, so a code request for an unknown
   * address "succeeds" without sending anything; a sign-up names a known
   * address instead, which is when a sign-in code goes out.
   */
  const handleContinueWithEmail = async ({ email }: { email: string }) => {
    update({ loading: true, error: null, passwordlessSignUp: true, verifyOrigin: 'sign-in' })
    try {
      const result = await signUp({ email })
      await finishSignUp(result, email, true)
    } catch (error) {
      const code = codeOf(error)
      if (code === 'userExists') {
        await continueWithExistingAccount(email)
      } else if (code === 'unsupported') {
        // Clerk, and pools without EMAIL_OTP as a first factor, cannot create a passwordless account.
        update({ passwordlessSignUp: false })
        await handleEmailCodeSignIn({ email })
      } else {
        update({ error: signInCodeRequestError(error) })
      }
    } finally {
      update({ loading: false })
    }
  }

  const handleConfirmSignInCode = async (code: string) => {
    update({ loading: true, error: null })
    try {
      await confirmSignInCode({ code })
      onAuthenticated?.()
    } catch (error) {
      const errorCode = codeOf(error)
      if (errorCode === 'codeMismatch') update({ error: { key: key('signInCodeMismatch') } })
      else if (errorCode === 'codeExpired') update({ error: { key: key('signInCodeExpired') } })
      // Amplify keeps the pending challenge in memory only: after a reload there is nothing to confirm.
      else update({ error: { key: key('signInCodeFailed'), detail: messageOf(error) } })
    } finally {
      update({ loading: false })
    }
  }

  const handleResendSignInCode = async () => {
    if (!pendingEmail) return
    update({ resending: true, error: null })
    try {
      await signInWithEmailCode({ email: pendingEmail })
    } catch (error) {
      update({ error: { key: key('resendFailed'), detail: messageOf(error) } })
    } finally {
      update({ resending: false })
    }
  }

  /** Hands off to the provider's hosted page; the session comes back through the store. */
  const handleSocialSignIn = async (provider: SocialAuthProviderName) => {
    if (!socialProviders.includes(provider)) {
      update({ error: { key: 'auth.socialSignInUnavailable' } })
      return
    }
    update({ socialPending: true, error: null })
    try {
      await signInWithProvider(provider)
    } catch (error) {
      update({ socialPending: false, error: { key: 'auth.socialSignInFailed', detail: messageOf(error) } })
    }
  }

  /** Sign-up, password optional: without one the emailed code confirms the account and codes sign it in. */
  const submitSignUp = async (data: { email: string; password?: string }) => {
    const passwordless = data.password === undefined
    update({ loading: true, error: null, passwordlessSignUp: passwordless, verifyOrigin: 'sign-up' })
    try {
      const result = await signUp({ email: data.email, password: data.password })
      await finishSignUp(result, data.email, passwordless)
    } catch (error) {
      const code = codeOf(error)
      if (code === 'userExists') update({ error: { key: key('userExists') } })
      else if (code === 'invalidPassword') update({ error: { key: key('invalidPassword') } })
      // Includes `unsupported`, a pool that will not create a passwordless account: its message names the requirement.
      else update({ error: { key: key('signUpFailed'), detail: messageOf(error) } })
    } finally {
      update({ loading: false })
    }
  }

  const handleVerify = async (code: string) => {
    if (!pendingEmail) {
      update({ error: { key: key('verifyNoEmail') } })
      return
    }
    update({ loading: true, error: null })
    try {
      const result = await confirmSignUp({ email: pendingEmail, code })
      if (result.autoSignedIn) {
        update({ pendingPassword: '' })
        onAuthenticated?.()
      } else if (pendingPassword) {
        // Verified after a sign-in attempt: sign in with the password it carried.
        try {
          const signInResult = await signIn({ email: pendingEmail, password: pendingPassword })
          update({ pendingPassword: '' })
          if (signInResult.status === 'complete') onAuthenticated?.()
          else update({ view: 'sign-in' })
        } catch (signInError) {
          logDev('Sign-in after verification failed:', signInError)
          update({ pendingPassword: '', view: 'sign-in' })
        }
      } else if (passwordlessSignUp) {
        // No password to sign in with: request a sign-in code, which owns loading and error from here.
        await handleEmailCodeSignIn({ email: pendingEmail })
        return
      } else if (postVerifyDestination === 'forgot-password') {
        update({ forgotPasswordSuccess: false, view: 'forgot-password' })
      } else {
        update({ view: 'sign-in' })
      }
      update({ error: null })
    } catch (error) {
      const errorCode = codeOf(error)
      if (errorCode === 'codeMismatch') update({ error: { key: key('verifyCodeMismatch') } })
      else if (errorCode === 'codeExpired') update({ error: { key: key('verifyCodeExpired') } })
      else update({ error: { key: key('verifyFailed'), detail: messageOf(error) } })
    } finally {
      update({ loading: false })
    }
  }

  const handleResendCode = async () => {
    if (!pendingEmail) return
    update({ resending: true, error: null })
    try {
      await resendCode(pendingEmail)
    } catch (error) {
      update({ error: { key: key('resendFailed'), detail: messageOf(error) } })
    } finally {
      update({ resending: false })
    }
  }

  const handleForgotPassword = async (email: string) => {
    update({ loading: true, error: null })
    try {
      const result = await forgotPassword(email)
      if (result.status === 'codeSent') update({ pendingEmail: email, view: 'reset-password' })
      else update({ pendingEmail: email, forgotPasswordSuccess: true })
    } catch (error) {
      const code = codeOf(error)
      // Do not reveal whether the account exists.
      if (code === 'userNotFound') update({ pendingEmail: email, forgotPasswordSuccess: true })
      else if (code === 'limitExceeded') update({ error: { key: key('limitExceeded') } })
      else update({ error: { key: key('resetCodeFailed'), detail: messageOf(error) } })
    } finally {
      update({ loading: false })
    }
  }

  const handleResetPassword = async ({ code, newPassword }: { code: string; newPassword: string }) => {
    if (!pendingEmail) {
      update({ error: { key: key('resetNoEmail') } })
      return
    }
    update({ loading: true, error: null })
    try {
      await resetPassword({ email: pendingEmail, code, newPassword })
      update({ resetPasswordSuccess: true })
    } catch (error) {
      const errorCode = codeOf(error)
      if (errorCode === 'codeMismatch') update({ error: { key: key('resetCodeMismatch') } })
      else if (errorCode === 'codeExpired') update({ error: { key: key('resetCodeExpired') } })
      else if (errorCode === 'invalidPassword') update({ error: { key: key('invalidPassword') } })
      else update({ error: { key: key('resetFailed'), detail: messageOf(error) } })
    } finally {
      update({ loading: false })
    }
  }

  const goToSignIn = () =>
    update({
      error: null,
      pendingPassword: '',
      passwordlessSignUp: false,
      postVerifyDestination: 'sign-in',
      forgotPasswordSuccess: false,
      resetPasswordSuccess: false,
      socialPending: false,
      view: 'sign-in',
    })

  const goToSignUp = () =>
    update({ error: null, pendingPassword: '', passwordlessSignUp: false, postVerifyDestination: 'sign-in', view: 'sign-up' })

  const goToForgotPassword = () =>
    update({ error: null, pendingPassword: '', passwordlessSignUp: false, forgotPasswordSuccess: false, view: 'forgot-password' })

  const goToChangeEmail = () =>
    update({
      error: null,
      pendingEmail: '',
      pendingPassword: '',
      passwordlessSignUp: false,
      postVerifyDestination: 'sign-in',
      view: verifyOrigin,
    })

  return {
    state,
    socialProviders,
    /** A redirect that already left the page must not look interactive, so the forms take the pending treatment. */
    busy: state.loading || state.socialPending,
    signIn: handleSignIn,
    continueWithEmail: handleContinueWithEmail,
    confirmSignInCode: handleConfirmSignInCode,
    resendSignInCode: handleResendSignInCode,
    socialSignIn: handleSocialSignIn,
    signUp: (data: { email: string; password: string }) => submitSignUp(data),
    passwordlessSignUp: (data: { email: string }) => submitSignUp({ email: data.email }),
    verify: handleVerify,
    resendCode: handleResendCode,
    forgotPassword: handleForgotPassword,
    resetPassword: handleResetPassword,
    goToSignIn,
    goToSignUp,
    goToForgotPassword,
    goToChangeEmail,
  }
}

export type AuthFlow = ReturnType<typeof useAuthFlow>
