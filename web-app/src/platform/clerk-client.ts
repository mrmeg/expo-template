/**
 * Stands in for `client/features/auth/provider/clerkClient.ts`, which is built
 * on `@clerk/clerk-expo`. The web app has no Clerk client yet: with Clerk as
 * the active provider every visitor is signed out, and each flow answers
 * `unsupported`, which the auth forms already show as a message. Cognito is
 * the provider the web app runs (`cognitoClient.ts`, shared unchanged).
 */
import { AuthError, type AuthClient } from '@/client/features/auth/provider/types'

function unsupported(): never {
  throw new AuthError('unsupported', 'Clerk sign-in is not built for the web app yet.')
}

export function createClerkAuthClient(): AuthClient {
  return {
    init: async () => {},
    getCurrentUser: async () => null,
    getToken: async () => null,
    signIn: async () => unsupported(),
    signInWithEmailCode: async () => unsupported(),
    confirmSignInCode: async () => unsupported(),
    signInWithProvider: async () => unsupported(),
    signUp: async () => unsupported(),
    confirmSignUp: async () => unsupported(),
    resendCode: async () => unsupported(),
    forgotPassword: async () => unsupported(),
    resetPassword: async () => unsupported(),
    signOut: async () => {},
    onAuthChange: () => () => {},
  }
}
