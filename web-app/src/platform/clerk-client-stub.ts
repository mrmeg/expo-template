/**
 * Build-time stub for `client/features/auth/provider/clerkClient.ts`, chosen
 * only in production builds where Clerk is not the selected auth provider
 * (Cognito-only or auth-off). Keeps `@clerk/clerk-js` completely out of those
 * builds while still satisfying `client/features/auth/provider/index.ts`.
 */
import { AuthError, type AuthClient } from '@/client/features/auth/provider/types'

function unavailable(): never {
  throw new AuthError('unsupported', 'Clerk sign-in is not enabled in this build.')
}

export function createClerkAuthClient(): AuthClient {
  return {
    init: async () => {},
    getCurrentUser: async () => null,
    getToken: async () => null,
    signIn: async () => unavailable(),
    signInWithEmailCode: async () => unavailable(),
    confirmSignInCode: async () => unavailable(),
    signInWithProvider: async () => unavailable(),
    signUp: async () => unavailable(),
    confirmSignUp: async () => unavailable(),
    resendCode: async () => unavailable(),
    forgotPassword: async () => unavailable(),
    resetPassword: async () => unavailable(),
    signOut: async () => {},
    onAuthChange: () => () => {},
  }
}
