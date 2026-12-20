/**
 * Browser Clerk implementation of `AuthClient`, standing in for
 * `client/features/auth/provider/clerkClient.ts` (which imports `@clerk/clerk-expo`).
 *
 * Uses Clerk's headless browser SDK (`@clerk/clerk-js/headless`), loaded lazily
 * via dynamic `import()` on first use in the browser so:
 *   - it never runs during SSR,
 *   - even when Clerk is enabled, the SDK stays out of the eager entry chunk,
 *   - and in Cognito-only or auth-off production builds `vite/template.ts`
 *     replaces this file with `clerk-client-stub.ts` so zero Clerk code ships.
 *
 * Mirrors `client/features/auth/provider/clerkClient.ts` flow for flow:
 * password sign-in, password sign-up + emailed code verification, forgot/reset
 * password via `reset_password_email_code`, account deletion, and session
 * change listeners. Email-code sign-in, social sign-in, and passwordless
 * sign-up reject with `AuthError("unsupported", …)` without touching the SDK.
 */
import {
  AuthError,
  type AuthChangeEvent,
  type AuthClient,
  type AuthErrorCode,
  type AuthFlowResult,
  type ConfirmSignUpResult,
  type ForgotPasswordResult,
} from '@/client/features/auth/provider/types'
import type { User } from '@/client/features/auth/stores/authStore'
import { logDev } from '@/client/lib/devtools'

/** Narrow structural surface of `@clerk/clerk-js/headless`'s `Clerk` instance. */
export interface ClerkBrowserSignIn {
  create(params: Record<string, unknown>): Promise<{ status?: string | null; createdSessionId?: string | null }>
  attemptFirstFactor(params: Record<string, unknown>): Promise<{ status?: string | null; createdSessionId?: string | null }>
  resetPassword(params: { password: string }): Promise<{ status?: string | null; createdSessionId?: string | null }>
}

export interface ClerkBrowserSignUp {
  create(params: Record<string, unknown>): Promise<{ status?: string | null; createdSessionId?: string | null }>
  prepareEmailAddressVerification(params: { strategy: string }): Promise<unknown>
  attemptEmailAddressVerification(params: { code: string }): Promise<{ status?: string | null; createdSessionId?: string | null }>
}

export interface ClerkBrowserUser {
  id: string
  username?: string | null
  primaryEmailAddress?: { emailAddress: string } | null
  emailAddresses: Array<{ emailAddress: string }>
  delete(): Promise<void>
}

export interface ClerkBrowserSession {
  id: string
  getToken(): Promise<string | null>
}

export interface ClerkBrowserInstance {
  loaded?: boolean
  user?: ClerkBrowserUser | null
  session?: ClerkBrowserSession | null
  client?: {
    signIn?: ClerkBrowserSignIn
    signUp?: ClerkBrowserSignUp
  } | null
  load(): Promise<void>
  setActive(params: { session?: string | null }): Promise<void>
  signOut(): Promise<void>
  addListener(callback: (emission: { session?: ClerkBrowserSession | null }) => void): () => void
}

export interface ClerkBrowserClientOptions {
  /** Overrides `process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` (primarily for tests). */
  publishableKey?: string
  /** Custom SDK loader (primarily for tests so they never hit the network). */
  loadClerk?: (publishableKey: string) => Promise<ClerkBrowserInstance | null>
  /** Timeout for `clerk.load()` in milliseconds. Defaults to `CLERK_LOAD_TIMEOUT_MS`. */
  loadTimeoutMs?: number
}

export const CLERK_LOAD_TIMEOUT_MS = 10_000

const ERROR_CODE_BY_CLERK_CODE: Record<string, AuthErrorCode> = {
  form_identifier_not_found: 'userNotFound',
  form_password_incorrect: 'incorrectCredentials',
  form_identifier_exists: 'userExists',
  form_password_pwned: 'invalidPassword',
  form_password_length_too_short: 'invalidPassword',
  form_password_validation_failed: 'invalidPassword',
  form_code_incorrect: 'codeMismatch',
  verification_expired: 'codeExpired',
  verification_failed: 'codeMismatch',
  too_many_requests: 'limitExceeded',
}

interface ClerkApiErrorShape {
  errors?: Array<{ code?: string; message?: string; longMessage?: string }>
}

function toAuthError(error: unknown): AuthError {
  if (error instanceof AuthError) return error
  const first = (error as ClerkApiErrorShape)?.errors?.[0]
  if (first) {
    const code = ERROR_CODE_BY_CLERK_CODE[first.code ?? ''] ?? 'unknown'
    return new AuthError(code, first.longMessage ?? first.message ?? 'Authentication failed')
  }
  const message = error instanceof Error ? error.message : String(error)
  return new AuthError('unknown', message)
}

async function withAuthErrors<T>(action: () => Promise<T>): Promise<T> {
  try {
    return await action()
  } catch (error) {
    throw toAuthError(error)
  }
}

type ClerkConstructor = new (publishableKey: string) => ClerkBrowserInstance

async function defaultLoadClerk(publishableKey: string): Promise<ClerkBrowserInstance | null> {
  if (typeof window === 'undefined') return null
  // `@clerk/clerk-js/headless` is CJS/UMD; Vite surfaces `Clerk` as named or under `default`.
  const mod = (await import('@clerk/clerk-js/headless')) as unknown as {
    Clerk?: ClerkConstructor
    default?: { Clerk?: ClerkConstructor }
  }
  const ClerkClass = mod.Clerk ?? mod.default?.Clerk
  if (typeof ClerkClass !== 'function') {
    throw new Error('Clerk browser SDK did not export Clerk')
  }
  const instance = new ClerkClass(publishableKey)
  await instance.load()
  return instance
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<{ timedOut: true } | { timedOut: false; value: T }> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<{ timedOut: true }>((resolve) => {
    timer = setTimeout(() => resolve({ timedOut: true }), timeoutMs)
  })
  return Promise.race([
    promise.then(value => ({ timedOut: false as const, value })),
    timeout,
  ]).finally(() => {
    if (timer !== undefined) clearTimeout(timer)
  })
}

export function createClerkAuthClient(options: ClerkBrowserClientOptions = {}): AuthClient {
  const publishableKey = options.publishableKey ?? process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY ?? ''
  const loadSdk = options.loadClerk ?? defaultLoadClerk
  const loadTimeoutMs = options.loadTimeoutMs ?? CLERK_LOAD_TIMEOUT_MS

  let instance: ClerkBrowserInstance | null = null
  let loadPromise: Promise<ClerkBrowserInstance | null> | null = null
  let initPromise: Promise<void> | null = null
  let settled = false

  function startLoad(): Promise<ClerkBrowserInstance | null> {
    if (loadPromise !== null) return loadPromise
    if (publishableKey.trim() === '') {
      settled = true
      loadPromise = Promise.resolve(null)
      return loadPromise
    }
    loadPromise = loadSdk(publishableKey)
      .then((loaded) => {
        instance = loaded
        settled = true
        return loaded
      })
      .catch((error) => {
        logDev('Clerk failed to load; continuing unauthenticated:', error)
        instance = null
        settled = true
        return null
      })
    return loadPromise
  }

  async function waitForLoad(): Promise<void> {
    if (settled) return
    const result = await withTimeout(startLoad(), loadTimeoutMs)
    if (result.timedOut) {
      logDev(`Clerk did not finish loading within ${loadTimeoutMs / 1000}s; continuing unauthenticated`)
    }
  }

  async function clerkInstance(): Promise<ClerkBrowserInstance | null> {
    if (initPromise === null) initPromise = waitForLoad()
    await initPromise
    return instance
  }

  async function requireClerk(): Promise<ClerkBrowserInstance> {
    const clerk = await clerkInstance()
    if (!clerk) throw new AuthError('unknown', 'Clerk client is not ready')
    return clerk
  }

  function toUser(clerk: ClerkBrowserInstance | null): User | null {
    const clerkUser = clerk?.user
    if (!clerk || !clerkUser || !clerk.session) return null
    const email = clerkUser.primaryEmailAddress?.emailAddress ?? clerkUser.emailAddresses[0]?.emailAddress
    return {
      userId: clerkUser.id,
      username: clerkUser.username ?? email ?? clerkUser.id,
      email,
    }
  }

  return {
    async init() {
      await clerkInstance()
    },

    async getCurrentUser(): Promise<User | null> {
      const clerk = await clerkInstance()
      return toUser(clerk)
    },

    async getToken(): Promise<string | null> {
      try {
        const clerk = await clerkInstance()
        return (await clerk?.session?.getToken()) ?? null
      } catch {
        return null
      }
    },

    async signIn({ email, password }): Promise<AuthFlowResult> {
      return withAuthErrors(async () => {
        const clerk = await requireClerk()
        const signIn = clerk.client?.signIn
        if (!signIn) throw new AuthError('unknown', 'Clerk client is not ready')

        const result = await signIn.create({ identifier: email, password })
        if (result.status === 'complete') {
          await clerk.setActive({ session: result.createdSessionId })
          return { status: 'complete' }
        }
        throw new AuthError('unknown', `Unsupported sign-in status: ${result.status ?? 'unknown'}`)
      })
    },

    async signInWithEmailCode(): Promise<AuthFlowResult> {
      throw new AuthError(
        'unsupported',
        'Email-code sign-in is not implemented for Clerk. Use password sign-in or switch EXPO_PUBLIC_AUTH_PROVIDER to cognito.',
      )
    },

    async confirmSignInCode(): Promise<{ status: 'complete' }> {
      throw new AuthError(
        'unsupported',
        'Email-code sign-in is not implemented for Clerk. Use password sign-in or switch EXPO_PUBLIC_AUTH_PROVIDER to cognito.',
      )
    },

    async signInWithProvider(): Promise<void> {
      throw new AuthError(
        'unsupported',
        'Social sign-in is not implemented for Clerk. Use password sign-in or switch EXPO_PUBLIC_AUTH_PROVIDER to cognito.',
      )
    },

    async signUp({ email, password }): Promise<AuthFlowResult> {
      if (password === undefined) {
        throw new AuthError(
          'unsupported',
          'Signing up without a password is not implemented for Clerk. Provide a password or switch EXPO_PUBLIC_AUTH_PROVIDER to cognito.',
        )
      }

      return withAuthErrors(async () => {
        const clerk = await requireClerk()
        const signUp = clerk.client?.signUp
        if (!signUp) throw new AuthError('unknown', 'Clerk client is not ready')

        const result = await signUp.create({ emailAddress: email, password })
        if (result.status === 'complete') {
          await clerk.setActive({ session: result.createdSessionId })
          return { status: 'complete' }
        }

        await signUp.prepareEmailAddressVerification({ strategy: 'email_code' })
        return { status: 'needsConfirmation' }
      })
    },

    async confirmSignUp({ code }): Promise<ConfirmSignUpResult> {
      return withAuthErrors(async () => {
        const clerk = await requireClerk()
        const signUp = clerk.client?.signUp
        if (!signUp) throw new AuthError('unknown', 'Clerk client is not ready')

        const result = await signUp.attemptEmailAddressVerification({ code })
        if (result.status !== 'complete') {
          throw new AuthError('unknown', `Verification incomplete: ${result.status ?? 'unknown'}`)
        }

        await clerk.setActive({ session: result.createdSessionId })
        return { status: 'complete', autoSignedIn: true }
      })
    },

    async resendCode(): Promise<void> {
      await withAuthErrors(async () => {
        const clerk = await requireClerk()
        const signUp = clerk.client?.signUp
        if (!signUp) throw new AuthError('unknown', 'Clerk client is not ready')
        await signUp.prepareEmailAddressVerification({ strategy: 'email_code' })
      })
    },

    async forgotPassword(email): Promise<ForgotPasswordResult> {
      return withAuthErrors(async () => {
        const clerk = await requireClerk()
        const signIn = clerk.client?.signIn
        if (!signIn) throw new AuthError('unknown', 'Clerk client is not ready')

        await signIn.create({
          strategy: 'reset_password_email_code',
          identifier: email,
        })
        return { status: 'codeSent' }
      })
    },

    async resetPassword({ code, newPassword }): Promise<void> {
      await withAuthErrors(async () => {
        const clerk = await requireClerk()
        const signIn = clerk.client?.signIn
        if (!signIn) throw new AuthError('unknown', 'Clerk client is not ready')

        const result = await signIn.attemptFirstFactor({
          strategy: 'reset_password_email_code',
          code,
          password: newPassword,
        })

        if (result.status === 'complete') {
          await clerk.setActive({ session: result.createdSessionId })
          return
        }
        if (result.status === 'needs_new_password') {
          const reset = await signIn.resetPassword({ password: newPassword })
          if (reset.status === 'complete') {
            await clerk.setActive({ session: reset.createdSessionId })
            return
          }
        }
        throw new AuthError('unknown', `Password reset incomplete: ${result.status ?? 'unknown'}`)
      })
    },

    async signOut(): Promise<void> {
      const clerk = await clerkInstance()
      await clerk?.signOut()
    },

    async deleteAccount(): Promise<void> {
      await withAuthErrors(async () => {
        const clerk = await requireClerk()
        const user = clerk.user
        if (!user || !clerk.session) {
          throw new AuthError('unknown', 'No signed-in user to delete')
        }
        await user.delete()
      })
    },

    onAuthChange(callback: (event: AuthChangeEvent) => void) {
      let disposed = false
      let removeListener: (() => void) | undefined

      const attach = (clerk: ClerkBrowserInstance, hadSessionAtStart: boolean) => {
        let hadSession = hadSessionAtStart
        removeListener = clerk.addListener(({ session }) => {
          const hasSession = Boolean(session)
          if (hadSession === hasSession) return
          hadSession = hasSession
          callback(hasSession ? { type: 'signedIn' } : { type: 'signedOut' })
        })
      }

      void clerkInstance().then(async (clerk) => {
        if (disposed) return
        if (clerk && settled) {
          attach(clerk, Boolean(clerk.session))
          return
        }
        // Startup timed out before Clerk finished loading: attach once load
        // resolves and treat a restored session as a sign-in transition.
        const late = await startLoad()
        if (!disposed && late) {
          attach(late, false)
          if (late.session) callback({ type: 'signedIn' })
        }
      })

      return () => {
        disposed = true
        removeListener?.()
      }
    },
  }
}
