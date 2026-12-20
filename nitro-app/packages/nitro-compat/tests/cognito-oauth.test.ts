/**
 * Tests for Cognito Managed Login OAuth2 + PKCE (`S256`) in
 * `shims/aws-amplify/oauth.ts` and `shims/aws-amplify/cognito.ts`.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import { runAuthSession, type AuthSessionPorts } from '../src/rn/authSession'
import {
  base64UrlEncode,
  buildAuthorizeUrl,
  computeCodeChallenge,
  computeCodeChallengeAsync,
  generateCodeVerifier,
  parseOAuthCallbackUrl,
  resolveIdentityProvider,
  setAuthSessionOpener,
  sha256,
  utf8Bytes,
} from '../src/shims/aws-amplify/oauth'
import { hostMock } from './hostMock'

const keychain = new Map<string, string>()

interface FetchRecord {
  url: string
  method: string
  headers: Record<string, string>
  body: string
}

let fetchCalls: FetchRecord[] = []
let fetchHandler: (url: string, init?: RequestInit) => Promise<Response>

const originalFetch = globalThis.fetch

function jwt(payload: Record<string, unknown>): string {
  const part = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url')
  return `${part({ alg: 'none' })}.${part(payload)}.sig`
}

const inAnHour = () => Math.floor(Date.now() / 1000) + 3600

function oauthTokenJson(overrides: { exp?: number; refreshToken?: string | null; email?: string } = {}) {
  return {
    access_token: jwt({ sub: 'oauth-user-1', exp: overrides.exp ?? inAnHour() }),
    id_token: jwt({
      sub: 'oauth-user-1',
      email: overrides.email ?? 'ada@example.com',
      'cognito:username': 'Google_12345',
    }),
    ...(overrides.refreshToken === null
      ? null
      : { refresh_token: overrides.refreshToken ?? 'oauth-refresh-1' }),
    expires_in: 3600,
    token_type: 'Bearer',
  }
}

async function loadCognito(withOAuth = true) {
  const cognito = (await import(
    `../src/shims/aws-amplify/cognito.ts?${Math.random()}`
  )) as typeof import('../src/shims/aws-amplify/cognito')

  cognito.configure({
    Auth: {
      Cognito: {
        userPoolId: 'us-east-1_pool',
        userPoolClientId: 'client-oauth-1',
        ...(withOAuth
          ? {
              loginWith: {
                oauth: {
                  domain: 'https://demo.auth.us-east-1.amazoncognito.com/',
                  scopes: ['openid', 'email', 'profile'],
                  responseType: 'code',
                  redirectSignIn: ['templatenitro://'],
                  redirectSignOut: ['templatenitro://'],
                },
              },
            }
          : null),
      },
    },
  })

  const events: Array<{ event: string; data?: unknown }> = []
  cognito.listen('auth', ({ payload }) => events.push({ event: payload.event, data: payload.data }))
  return { cognito, events }
}

function createFakeAuthSessionPorts(onOpen: (url: string, emitLink: (link: string) => void, emitState: (state: string) => void) => void) {
  const links = new Set<(url: string) => void>()
  const states = new Set<(state: string) => void>()
  const opened: string[] = []
  const ports: AuthSessionPorts = {
    async open(url) {
      opened.push(url)
      queueMicrotask(() => {
        onOpen(
          url,
          link => [...links].forEach(fn => fn(link)),
          state => [...states].forEach(fn => fn(state)),
        )
      })
    },
    onLink(handler) {
      links.add(handler)
      return () => links.delete(handler)
    },
    onAppState(handler) {
      states.add(handler)
      return () => states.delete(handler)
    },
  }
  return { ports, opened }
}

beforeAll(() => {
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
    const headers: Record<string, string> = {}
    if (init?.headers && typeof init.headers === 'object' && !Array.isArray(init.headers)) {
      for (const [k, v] of Object.entries(init.headers as Record<string, string>)) headers[k] = v
    }
    fetchCalls.push({
      url,
      method: init?.method ?? 'GET',
      headers,
      body: typeof init?.body === 'string' ? init.body : '',
    })
    return fetchHandler(url, init)
  }) as unknown as typeof fetch

  hostMock.secureStore = {
    getItem: async (key: string) => keychain.get(key),
    setItem: async (key: string, value: string) => void keychain.set(key, value),
    removeItem: async (key: string) => void keychain.delete(key),
  }
})

afterAll(() => {
  globalThis.fetch = originalFetch
  setAuthSessionOpener(undefined)
})

beforeEach(() => {
  keychain.clear()
  fetchCalls = []
  setAuthSessionOpener(undefined)
  fetchHandler = async () => new Response(JSON.stringify({}), { status: 200 })
})

afterEach(() => {
  setAuthSessionOpener(undefined)
})

describe('PKCE S256 and SHA-256 primitives', () => {
  test('pure-TS SHA-256 matches FIPS 180-4 test vectors', () => {
    const toHex = (bytes: Uint8Array) => [...bytes].map(b => b.toString(16).padStart(2, '0')).join('')

    // Empty input
    expect(toHex(sha256(utf8Bytes('')))).toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    )
    // "abc"
    expect(toHex(sha256(utf8Bytes('abc')))).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    )
  })

  test('PKCE S256 code_challenge matches RFC 7636 Appendix B test vector', async () => {
    const verifier = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'
    const expected = 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM'

    expect(computeCodeChallenge(verifier)).toBe(expected)
    expect(await computeCodeChallengeAsync(verifier)).toBe(expected)
  })

  test('generateCodeVerifier produces RFC 7636 URL-safe verifiers even without crypto.getRandomValues', () => {
    const v1 = generateCodeVerifier()
    expect(v1.length).toBeGreaterThanOrEqual(43)
    expect(v1.length).toBeLessThanOrEqual(128)
    expect(/^[A-Za-z0-9_-]+$/.test(v1)).toBe(true)

    // Simulate Hermes where `crypto` is absent
    const desc = Object.getOwnPropertyDescriptor(globalThis, 'crypto')
    Object.defineProperty(globalThis, 'crypto', { value: undefined, configurable: true })
    try {
      const fallback1 = generateCodeVerifier()
      const fallback2 = generateCodeVerifier()
      expect(fallback1.length).toBe(43)
      expect(/^[A-Za-z0-9_-]+$/.test(fallback1)).toBe(true)
      expect(fallback1).not.toBe(fallback2)
    } finally {
      if (desc) Object.defineProperty(globalThis, 'crypto', desc)
    }
  })

  test('base64UrlEncode strips padding and uses URL-safe alphabet', () => {
    expect(base64UrlEncode(new Uint8Array([0xfb, 0xff, 0xfe]))).toBe('-__-')
    expect(base64UrlEncode(new Uint8Array([0x61]))).toBe('YQ')
  })
})

describe('Authorize URL and callback parsing', () => {
  test('builds Cognito /oauth2/authorize URL with PKCE S256 and mapped identity_provider', () => {
    expect(resolveIdentityProvider('Google')).toBe('Google')
    expect(resolveIdentityProvider('Apple')).toBe('SignInWithApple')
    expect(resolveIdentityProvider('Amazon')).toBe('LoginWithAmazon')
    expect(resolveIdentityProvider({ custom: 'OktaSAML' })).toBe('OktaSAML')

    const url = buildAuthorizeUrl({
      domain: 'demo.auth.us-east-1.amazoncognito.com',
      clientId: 'client-1',
      redirectUri: 'templatenitro://',
      scopes: ['openid', 'email', 'profile'],
      codeChallenge: 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',
      state: 'state-xyz',
      identityProvider: resolveIdentityProvider('Apple'),
    })

    const parsed = new URL(url)
    expect(parsed.origin + parsed.pathname).toBe(
      'https://demo.auth.us-east-1.amazoncognito.com/oauth2/authorize',
    )
    expect(parsed.searchParams.get('response_type')).toBe('code')
    expect(parsed.searchParams.get('client_id')).toBe('client-1')
    expect(parsed.searchParams.get('redirect_uri')).toBe('templatenitro://')
    expect(parsed.searchParams.get('scope')).toBe('openid email profile')
    expect(parsed.searchParams.get('code_challenge')).toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM')
    expect(parsed.searchParams.get('code_challenge_method')).toBe('S256')
    expect(parsed.searchParams.get('state')).toBe('state-xyz')
    expect(parsed.searchParams.get('identity_provider')).toBe('SignInWithApple')
  })

  test('parses custom-scheme callback URLs for both code and error cases', () => {
    expect(parseOAuthCallbackUrl('templatenitro://?code=abc123&state=st456')).toEqual({
      code: 'abc123',
      state: 'st456',
      error: undefined,
      errorDescription: undefined,
    })

    expect(
      parseOAuthCallbackUrl(
        'templatenitro://auth/callback?error=access_denied&error_description=User+cancelled+login',
      ),
    ).toEqual({
      code: undefined,
      state: undefined,
      error: 'access_denied',
      errorDescription: 'User cancelled login',
    })
  })
})

describe('signInWithRedirect end-to-end flow', () => {
  test('opens browser via runAuthSession, verifies state & PKCE, exchanges code, stores session, and emits Hub events', async () => {
    const { cognito, events } = await loadCognito(true)
    const tokenReply = oauthTokenJson()
    let sentChallenge = ''

    const { ports, opened } = createFakeAuthSessionPorts((url, emitLink, emitState) => {
      const parsed = new URL(url)
      sentChallenge = parsed.searchParams.get('code_challenge') ?? ''
      const state = parsed.searchParams.get('state') ?? ''
      expect(parsed.searchParams.get('identity_provider')).toBe('Google')
      emitState('background')
      emitLink(`templatenitro://?code=auth-code-99&state=${encodeURIComponent(state)}`)
    })

    setAuthSessionOpener((url, redirectUrl) => runAuthSession(ports, url, redirectUrl))

    fetchHandler = async () => new Response(JSON.stringify(tokenReply), { status: 200 })

    await cognito.signInWithRedirect({ provider: 'Google' })

    expect(opened.length).toBe(1)
    expect(fetchCalls.length).toBe(1)
    expect(fetchCalls[0]!.url).toBe('https://demo.auth.us-east-1.amazoncognito.com/oauth2/token')
    expect(fetchCalls[0]!.headers['Content-Type']).toBe('application/x-www-form-urlencoded')

    const form = new URLSearchParams(fetchCalls[0]!.body)
    expect(form.get('grant_type')).toBe('authorization_code')
    expect(form.get('client_id')).toBe('client-oauth-1')
    expect(form.get('code')).toBe('auth-code-99')
    expect(form.get('redirect_uri')).toBe('templatenitro://')
    const verifier = form.get('code_verifier') ?? ''
    expect(computeCodeChallenge(verifier)).toBe(sentChallenge)

    // Hub events match Amplify v6
    expect(events.map(e => e.event)).toEqual(['signInWithRedirect', 'signedIn'])

    // Session is persisted in SecureStore and readable via getCurrentUser / fetchAuthSession
    const user = await cognito.getCurrentUser()
    expect(user).toEqual({
      userId: 'oauth-user-1',
      username: 'Google_12345',
      signInDetails: { loginId: 'ada@example.com' },
    })
    const session = await cognito.fetchAuthSession()
    expect(session.tokens?.accessToken.toString()).toBe(tokenReply.access_token)
    expect(session.tokens?.idToken.payload.email).toBe('ada@example.com')
    expect(keychain.has('cognito.session')).toBe(true)
  })

  test('rejects callback when state parameter does not match (CSRF protection)', async () => {
    const { cognito, events } = await loadCognito(true)
    setAuthSessionOpener(async () => ({
      type: 'success',
      url: 'templatenitro://?code=stolen-code&state=wrong-state',
    }))

    let thrown: Error | undefined
    try {
      await cognito.signInWithRedirect({ provider: 'Apple' })
    } catch (error) {
      thrown = error as Error
    }

    expect(thrown?.name).toBe('OAuthStateMismatchException')
    expect(fetchCalls).toEqual([])
    expect(events.map(e => e.event)).toEqual(['signInWithRedirect_failure'])
    expect((await cognito.fetchAuthSession()).tokens).toBeUndefined()
  })

  test('rejects when browser is dismissed and emits signInWithRedirect_failure', async () => {
    const { cognito, events } = await loadCognito(true)
    setAuthSessionOpener(async () => ({ type: 'dismiss' }))

    let thrown: Error | undefined
    try {
      await cognito.signInWithRedirect({ provider: 'Google' })
    } catch (error) {
      thrown = error as Error
    }

    expect(thrown?.name).toBe('UserCancelledException')
    expect(fetchCalls).toEqual([])
    expect(events.map(e => e.event)).toEqual(['signInWithRedirect_failure'])
  })

  test('rejects with OAuthNotConfigureException when loginWith.oauth is omitted', async () => {
    const { cognito, events } = await loadCognito(false)

    let thrown: Error | undefined
    try {
      await cognito.signInWithRedirect({ provider: 'Google' })
    } catch (error) {
      thrown = error as Error
    }

    expect(thrown?.name).toBe('OAuthNotConfigureException')
    expect(events.map(e => e.event)).toEqual(['signInWithRedirect_failure'])
  })

  test('refreshes an expiring OAuth session through /oauth2/token and preserves refreshToken', async () => {
    const { cognito, events } = await loadCognito(true)
    const expiring = oauthTokenJson({ exp: Math.floor(Date.now() / 1000) + 15 })
    const renewed = oauthTokenJson({ exp: inAnHour(), refreshToken: null })

    setAuthSessionOpener(async url => {
      const state = new URL(url).searchParams.get('state')!
      return { type: 'success', url: `templatenitro://?code=code-1&state=${encodeURIComponent(state)}` }
    })

    let callIndex = 0
    fetchHandler = async () => {
      callIndex++
      return new Response(JSON.stringify(callIndex === 1 ? expiring : renewed), { status: 200 })
    }

    await cognito.signInWithRedirect({ provider: 'Google' })
    const session = await cognito.fetchAuthSession()

    expect(fetchCalls.length).toBe(2)
    expect(fetchCalls[1]!.url).toBe('https://demo.auth.us-east-1.amazoncognito.com/oauth2/token')
    const refreshForm = new URLSearchParams(fetchCalls[1]!.body)
    expect(refreshForm.get('grant_type')).toBe('refresh_token')
    expect(refreshForm.get('refresh_token')).toBe('oauth-refresh-1')
    expect(session.tokens?.accessToken.toString()).toBe(renewed.access_token)
    expect(JSON.parse(keychain.get('cognito.session')!).refreshToken).toBe('oauth-refresh-1')
    expect(events.map(e => e.event)).toEqual(['signInWithRedirect', 'signedIn', 'tokenRefresh'])
  })

  test('signOut({ global: true }) revokes OAuth token, calls GlobalSignOut, and opens /logout', async () => {
    const { cognito, events } = await loadCognito(true)
    const openedUrls: string[] = []

    setAuthSessionOpener(async url => {
      openedUrls.push(url)
      if (url.includes('/oauth2/authorize')) {
        const state = new URL(url).searchParams.get('state')!
        return { type: 'success', url: `templatenitro://?code=code-2&state=${encodeURIComponent(state)}` }
      }
      return { type: 'success', url: 'templatenitro://' }
    })

    fetchHandler = async url => {
      if (url.includes('/oauth2/token')) {
        return new Response(JSON.stringify(oauthTokenJson()), { status: 200 })
      }
      return new Response(JSON.stringify({}), { status: 200 })
    }

    await cognito.signInWithRedirect({ provider: 'Apple' })
    await cognito.signOut({ global: true })

    expect(keychain.has('cognito.session')).toBe(false)
    expect(events.map(e => e.event)).toEqual(['signInWithRedirect', 'signedIn', 'signedOut'])

    // GlobalSignOut called on pool + revoke called on /oauth2/revoke + browser /logout opened
    expect(fetchCalls.some(c => c.headers['X-Amz-Target'] === 'AWSCognitoIdentityProviderService.GlobalSignOut')).toBe(true)
    expect(fetchCalls.some(c => c.url === 'https://demo.auth.us-east-1.amazoncognito.com/oauth2/revoke')).toBe(true)
    const logoutUrl = openedUrls.find(u => u.includes('/logout'))
    expect(logoutUrl).toBeDefined()
    const parsedLogout = new URL(logoutUrl!)
    expect(parsedLogout.searchParams.get('client_id')).toBe('client-oauth-1')
    expect(parsedLogout.searchParams.get('logout_uri')).toBe('templatenitro://')
  })
})
