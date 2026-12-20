/**
 * Unit tests for the browser Clerk `AuthClient` (`src/platform/clerk-client.ts`)
 * and build-time Clerk selection (`isClerkSelected` in `vite/template.ts`).
 *
 * Uses mocked Clerk browser instances so tests run with no Clerk keys or
 * network access, matching `client/features/auth/provider/__tests__/clerkClient.test.ts`.
 */
import { describe, expect, mock, test } from 'bun:test'

import { AuthError, isAuthError } from '@/client/features/auth/provider/types'

import {
  createClerkAuthClient,
  type ClerkBrowserInstance,
  type ClerkBrowserSession,
} from '@mrmeg/web-ui/platform/clerk-client'
import { isClerkSelected } from '@mrmeg/web-ui/vite'

function createMockClerk(overrides: Partial<ClerkBrowserInstance> = {}) {
  const listeners = new Set<(emission: { session?: ClerkBrowserSession | null }) => void>()
  const signIn = {
    create: mock(async (): Promise<{ status?: string | null; createdSessionId?: string | null }> => ({ status: 'complete', createdSessionId: 'sess_1' })),
    attemptFirstFactor: mock(async (): Promise<{ status?: string | null; createdSessionId?: string | null }> => ({ status: 'complete', createdSessionId: 'sess_reset' })),
    resetPassword: mock(async (): Promise<{ status?: string | null; createdSessionId?: string | null }> => ({ status: 'complete', createdSessionId: 'sess_reset_2' })),
  }
  const signUp = {
    create: mock(async (): Promise<{ status?: string | null; createdSessionId?: string | null }> => ({ status: 'missing_requirements', createdSessionId: null })),
    prepareEmailAddressVerification: mock(async () => ({})),
    attemptEmailAddressVerification: mock(async (): Promise<{ status?: string | null; createdSessionId?: string | null }> => ({ status: 'complete', createdSessionId: 'sess_signup' })),
  }
  const deleteUser = mock(async () => {})
  const setActive = mock(async () => {})
  const signOut = mock(async () => {})
  const load = mock(async () => {})

  const instance: ClerkBrowserInstance = {
    loaded: true,
    user: {
      id: 'user_123',
      username: 'ada',
      primaryEmailAddress: { emailAddress: 'ada@example.com' },
      emailAddresses: [{ emailAddress: 'ada@example.com' }],
      delete: deleteUser,
    },
    session: {
      id: 'sess_1',
      getToken: mock(async () => 'jwt_token_123'),
    },
    client: { signIn, signUp },
    load,
    setActive,
    signOut,
    addListener: mock((callback) => {
      listeners.add(callback)
      return () => {
        listeners.delete(callback)
      }
    }),
    ...overrides,
  }

  return {
    instance,
    signIn,
    signUp,
    deleteUser,
    setActive,
    signOut,
    emit(session: ClerkBrowserSession | null) {
      for (const listener of listeners) listener({ session })
    },
    listenerCount: () => listeners.size,
  }
}

describe('isClerkSelected', () => {
  test('returns false when no auth env is set', () => {
    expect(isClerkSelected({})).toBe(false)
  })

  test('selects Clerk when only Clerk publishable key is set', () => {
    expect(isClerkSelected({ EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: 'pk_test_123' })).toBe(true)
  })

  test('Cognito wins when both Cognito and Clerk are configured', () => {
    expect(isClerkSelected({
      EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: 'pk_test_123',
      EXPO_PUBLIC_USER_POOL_ID: 'us-east-1_abc',
      EXPO_PUBLIC_USER_POOL_CLIENT_ID: 'client_123',
    })).toBe(false)
  })

  test('explicit EXPO_PUBLIC_AUTH_PROVIDER overrides default precedence', () => {
    const both = {
      EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: 'pk_test_123',
      EXPO_PUBLIC_USER_POOL_ID: 'us-east-1_abc',
      EXPO_PUBLIC_USER_POOL_CLIENT_ID: 'client_123',
    }
    expect(isClerkSelected({ ...both, EXPO_PUBLIC_AUTH_PROVIDER: 'clerk' })).toBe(true)
    expect(isClerkSelected({ ...both, EXPO_PUBLIC_AUTH_PROVIDER: 'cognito' })).toBe(false)
  })

  test('returns false when explicitly set to clerk without a publishable key', () => {
    expect(isClerkSelected({ EXPO_PUBLIC_AUTH_PROVIDER: 'clerk' })).toBe(false)
  })
})

describe('createClerkAuthClient — unsupported flows', () => {
  test('rejects email-code sign-in, social sign-in, and passwordless sign-up without loading Clerk', async () => {
    const loadClerk = mock(async () => createMockClerk().instance)
    const client = createClerkAuthClient({ publishableKey: 'pk_test_123', loadClerk })

    const errors = await Promise.all([
      client.signInWithEmailCode({ email: 'ada@example.com' }).catch(err => err as unknown),
      client.confirmSignInCode({ code: '123456' }).catch(err => err as unknown),
      client.signInWithProvider('google').catch(err => err as unknown),
      client.signUp({ email: 'ada@example.com' }).catch(err => err as unknown),
    ])

    for (const error of errors) {
      expect(isAuthError(error)).toBe(true)
      expect((error as AuthError).code).toBe('unsupported')
      expect((error as AuthError).message).toContain('EXPO_PUBLIC_AUTH_PROVIDER')
    }
    expect(loadClerk).not.toHaveBeenCalled()
  })
})

describe('createClerkAuthClient — session and flows', () => {
  test('loads lazily once and returns user and token', async () => {
    const mockClerk = createMockClerk()
    const loadClerk = mock(async () => mockClerk.instance)
    const client = createClerkAuthClient({ publishableKey: 'pk_test_123', loadClerk })

    expect(loadClerk).not.toHaveBeenCalled()

    const user = await client.getCurrentUser()
    expect(user).toEqual({
      userId: 'user_123',
      username: 'ada',
      email: 'ada@example.com',
    })
    expect(await client.getToken()).toBe('jwt_token_123')
    expect(loadClerk).toHaveBeenCalledTimes(1)
    expect(loadClerk).toHaveBeenCalledWith('pk_test_123')
  })

  test('returns null user and token when no session is active', async () => {
    const mockClerk = createMockClerk({ user: null, session: null })
    const client = createClerkAuthClient({
      publishableKey: 'pk_test_123',
      loadClerk: async () => mockClerk.instance,
    })

    expect(await client.getCurrentUser()).toBeNull()
    expect(await client.getToken()).toBeNull()
  })

  test('signIn calls signIn.create and activates session', async () => {
    const mockClerk = createMockClerk()
    const client = createClerkAuthClient({
      publishableKey: 'pk_test_123',
      loadClerk: async () => mockClerk.instance,
    })

    const result = await client.signIn({ email: 'ada@example.com', password: 'password123' })
    expect(result).toEqual({ status: 'complete' })
    expect(mockClerk.signIn.create).toHaveBeenCalledWith({
      identifier: 'ada@example.com',
      password: 'password123',
    })
    expect(mockClerk.setActive).toHaveBeenCalledWith({ session: 'sess_1' })
  })

  test('signUp prepares email verification and confirmSignUp activates session', async () => {
    const mockClerk = createMockClerk()
    const client = createClerkAuthClient({
      publishableKey: 'pk_test_123',
      loadClerk: async () => mockClerk.instance,
    })

    const signUpResult = await client.signUp({ email: 'ada@example.com', password: 'password123' })
    expect(signUpResult).toEqual({ status: 'needsConfirmation' })
    expect(mockClerk.signUp.prepareEmailAddressVerification).toHaveBeenCalledWith({ strategy: 'email_code' })

    await client.resendCode('ada@example.com')
    expect(mockClerk.signUp.prepareEmailAddressVerification).toHaveBeenCalledTimes(2)

    const confirmResult = await client.confirmSignUp({ email: 'ada@example.com', code: '654321' })
    expect(confirmResult).toEqual({ status: 'complete', autoSignedIn: true })
    expect(mockClerk.setActive).toHaveBeenCalledWith({ session: 'sess_signup' })
  })

  test('forgotPassword and resetPassword handle both complete and needs_new_password', async () => {
    const mockClerk = createMockClerk()
    mockClerk.signIn.attemptFirstFactor.mockResolvedValueOnce({ status: 'needs_new_password', createdSessionId: null })
    const client = createClerkAuthClient({
      publishableKey: 'pk_test_123',
      loadClerk: async () => mockClerk.instance,
    })

    expect(await client.forgotPassword('ada@example.com')).toEqual({ status: 'codeSent' })
    expect(mockClerk.signIn.create).toHaveBeenCalledWith({
      strategy: 'reset_password_email_code',
      identifier: 'ada@example.com',
    })

    await client.resetPassword({ email: 'ada@example.com', code: '123456', newPassword: 'newpassword123' })
    expect(mockClerk.signIn.resetPassword).toHaveBeenCalledWith({ password: 'newpassword123' })
    expect(mockClerk.setActive).toHaveBeenCalledWith({ session: 'sess_reset_2' })
  })

  test('maps Clerk API error codes to normalized AuthError codes', async () => {
    const mockClerk = createMockClerk()
    mockClerk.signIn.create.mockRejectedValueOnce({
      errors: [{ code: 'form_password_incorrect', longMessage: 'Password is incorrect.' }],
    })
    const client = createClerkAuthClient({
      publishableKey: 'pk_test_123',
      loadClerk: async () => mockClerk.instance,
    })

    const error = await client.signIn({ email: 'ada@example.com', password: 'wrong' }).catch(err => err as unknown)
    expect(isAuthError(error)).toBe(true)
    expect((error as AuthError).code).toBe('incorrectCredentials')
    expect((error as AuthError).message).toBe('Password is incorrect.')
  })

  test('deleteAccount deletes signed-in user and rejects when signed out', async () => {
    const mockClerk = createMockClerk()
    const client = createClerkAuthClient({
      publishableKey: 'pk_test_123',
      loadClerk: async () => mockClerk.instance,
    })

    await client.deleteAccount!()
    expect(mockClerk.deleteUser).toHaveBeenCalledTimes(1)

    const signedOutClerk = createMockClerk({ user: null, session: null })
    const signedOutClient = createClerkAuthClient({
      publishableKey: 'pk_test_123',
      loadClerk: async () => signedOutClerk.instance,
    })
    const error = await signedOutClient.deleteAccount!().catch(err => err as unknown)
    expect(isAuthError(error)).toBe(true)
    expect((error as AuthError).code).toBe('unknown')
  })

  test('onAuthChange reports signedOut and signedIn transitions and cleans up', async () => {
    const mockClerk = createMockClerk()
    const client = createClerkAuthClient({
      publishableKey: 'pk_test_123',
      loadClerk: async () => mockClerk.instance,
    })

    const events: string[] = []
    const unsubscribe = client.onAuthChange(event => events.push(event.type))
    await client.init()
    // Let the microtask attaching the listener settle.
    await Promise.resolve()

    expect(mockClerk.listenerCount()).toBe(1)
    mockClerk.emit(null)
    mockClerk.emit(null) // duplicate state ignored
    mockClerk.emit({ id: 'sess_2', getToken: async () => 'tok' })
    expect(events).toEqual(['signedOut', 'signedIn'])

    unsubscribe()
    expect(mockClerk.listenerCount()).toBe(0)
  })
})
