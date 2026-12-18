/** See `./index.ts`. Every call rejects; reading the session finds nobody signed in. */
import { UNAVAILABLE } from './index'

function unavailable(): Promise<never> {
  return Promise.reject(new Error(UNAVAILABLE))
}

export const signIn = unavailable
export const signUp = unavailable
export const confirmSignIn = unavailable
export const confirmSignUp = unavailable
export const resendSignUpCode = unavailable
export const resetPassword = unavailable
export const confirmResetPassword = unavailable
export const updatePassword = unavailable
export const signInWithRedirect = unavailable
export const autoSignIn = unavailable
export const updateUserAttributes = unavailable
export const deleteUser = unavailable
export const getCurrentUser = unavailable
export const fetchUserAttributes = unavailable
export function signOut(): Promise<void> {
  return Promise.resolve()
}
export function fetchAuthSession(): Promise<{ tokens: undefined }> {
  return Promise.resolve({ tokens: undefined })
}
