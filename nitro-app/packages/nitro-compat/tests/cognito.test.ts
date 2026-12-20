/**
 * `shims/aws-amplify/cognito.ts` against a scripted pool: `bun test tests`.
 *
 * The pool is a list of replies, one per expected call, so each test also pins
 * what is sent. The keychain is a map.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import { hostMock } from './hostMock'

const keychain = new Map<string, string>()

interface Sent {
  target: string
  body: Record<string, unknown>
}
type Reply = { ok: Record<string, unknown> } | { error: string; message?: string } | { offline: true }

let replies: Reply[] = []
let sent: Sent[] = []

const originalFetch = globalThis.fetch
const mockFetch = (async (url: string, init: { headers: Record<string, string>; body: string }) => {
  sent.push({ target: init.headers['X-Amz-Target']!.split('.')[1]!, body: JSON.parse(init.body) })
  expect(url).toBe('https://cognito-idp.us-east-1.amazonaws.com/')
  const reply = replies.shift()
  if (reply === undefined) throw new Error(`Unexpected call: ${sent[sent.length - 1]!.target}`)
  if ('offline' in reply) throw new TypeError('Network request failed')
  if ('error' in reply) {
    return new Response(JSON.stringify({ __type: `com.amazonaws.cognito#${reply.error}`, message: reply.message ?? reply.error }), { status: 400 })
  }
  return new Response(JSON.stringify(reply.ok), { status: 200 })
}) as unknown as typeof fetch

beforeAll(() => {
  globalThis.fetch = mockFetch
  hostMock.secureStore = {
    getItem: async (key: string) => keychain.get(key),
    setItem: async (key: string, value: string) => void keychain.set(key, value),
    removeItem: async (key: string) => void keychain.delete(key),
  }
})

afterAll(() => {
  globalThis.fetch = originalFetch
})

function jwt(payload: Record<string, unknown>): string {
  const part = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url')
  return `${part({ alg: 'none' })}.${part(payload)}.signature`
}

const inAnHour = () => Math.floor(Date.now() / 1000) + 3600
function tokens(overrides: { exp?: number; refresh?: string | null; email?: string } = {}) {
  return {
    AccessToken: jwt({ sub: 'user-1', exp: overrides.exp ?? inAnHour() }),
    IdToken: jwt({ sub: 'user-1', email: overrides.email ?? 'zoë@example.com', 'cognito:username': 'user-1' }),
    ...(overrides.refresh === null ? null : { RefreshToken: overrides.refresh ?? 'refresh-1' }),
  }
}

/** A fresh copy of the module: its session and what is in progress are module state. */
async function load() {
  const cognito = (await import(`../src/shims/aws-amplify/cognito.ts?${Math.random()}`)) as typeof import('../src/shims/aws-amplify/cognito')
  cognito.configure({ Auth: { Cognito: { userPoolId: 'us-east-1_pool', userPoolClientId: 'client-1' } } })
  const events: string[] = []
  cognito.listen('auth', event => events.push(event.payload.event))
  return { cognito, events }
}

async function rejection(work: Promise<unknown>): Promise<Error> {
  try {
    await work
  } catch (error) {
    return error as Error
  }
  throw new Error('Expected a rejection')
}

beforeEach(() => {
  keychain.clear()
  replies = []
  sent = []
})

describe('password sign-in', () => {
  test('sends the password as USER_AUTH and keeps the session', async () => {
    const { cognito, events } = await load()
    const answered = tokens()
    replies = [{ ok: { AuthenticationResult: answered } }]

    const result = await cognito.signIn({ username: 'a@example.com', password: 'hunter2!' })

    expect(result).toEqual({ isSignedIn: true, nextStep: { signInStep: 'DONE' } })
    expect(sent).toEqual([{
      target: 'InitiateAuth',
      body: { ClientId: 'client-1', AuthFlow: 'USER_AUTH', AuthParameters: { USERNAME: 'a@example.com', PREFERRED_CHALLENGE: 'PASSWORD', PASSWORD: 'hunter2!' } },
    }])
    expect(events).toEqual(['signedIn'])
    expect(await cognito.getCurrentUser()).toEqual({ userId: 'user-1', username: 'user-1', signInDetails: { loginId: 'zoë@example.com' } })
    const session = await cognito.fetchAuthSession()
    expect(session.tokens?.accessToken.toString()).toBe(answered.AccessToken)
    expect(session.tokens?.idToken.payload.email).toBe('zoë@example.com')
    expect(session.userSub).toBe('user-1')
  })

  test('a refusal throws under Cognito\'s exception name', async () => {
    const { cognito, events } = await load()
    replies = [{ error: 'NotAuthorizedException', message: 'Incorrect username or password.' }]

    const error = await rejection(cognito.signIn({ username: 'a@example.com', password: 'wrong' }))

    expect(error.name).toBe('NotAuthorizedException')
    expect(error.message).toBe('Incorrect username or password.')
    expect(events).toEqual([])
    expect((await cognito.fetchAuthSession()).tokens).toBeUndefined()
  })

  test('an unconfirmed account is a step, as Amplify answers it', async () => {
    const { cognito } = await load()
    replies = [{ error: 'UserNotConfirmedException' }]

    expect(await cognito.signIn({ username: 'a@example.com', password: 'hunter2!' }))
      .toEqual({ isSignedIn: false, nextStep: { signInStep: 'CONFIRM_SIGN_UP' } })
  })

  test('no reply is a network error', async () => {
    const { cognito } = await load()
    replies = [{ offline: true }]

    expect((await rejection(cognito.signIn({ username: 'a@example.com', password: 'x' }))).name).toBe('NetworkError')
  })
})

describe('emailed code sign-in', () => {
  test('asks for a code, then answers it', async () => {
    const { cognito, events } = await load()
    replies = [
      { ok: { ChallengeName: 'EMAIL_OTP', Session: 'session-1' } },
      { ok: { AuthenticationResult: tokens() } },
    ]

    const asked = await cognito.signIn({ username: 'a@example.com', options: { authFlowType: 'USER_AUTH', preferredChallenge: 'EMAIL_OTP' } })
    expect(asked).toEqual({ isSignedIn: false, nextStep: { signInStep: 'CONFIRM_SIGN_IN_WITH_EMAIL_CODE' } })
    expect(sent[0]!.body.AuthParameters).toEqual({ USERNAME: 'a@example.com', PREFERRED_CHALLENGE: 'EMAIL_OTP' })

    const done = await cognito.confirmSignIn({ challengeResponse: '12345678' })
    expect(done.isSignedIn).toBe(true)
    expect(sent[1]).toEqual({
      target: 'RespondToAuthChallenge',
      body: { ClientId: 'client-1', ChallengeName: 'EMAIL_OTP', Session: 'session-1', ChallengeResponses: { USERNAME: 'a@example.com', EMAIL_OTP_CODE: '12345678' } },
    })
    expect(events).toEqual(['signedIn'])
  })

  test('picks the code from a list of factors', async () => {
    const { cognito } = await load()
    replies = [
      { ok: { ChallengeName: 'SELECT_CHALLENGE', Session: 'session-0', AvailableChallenges: ['PASSWORD', 'EMAIL_OTP'] } },
      { ok: { ChallengeName: 'EMAIL_OTP', Session: 'session-1' } },
    ]

    const asked = await cognito.signIn({ username: 'a@example.com', options: { authFlowType: 'USER_AUTH', preferredChallenge: 'EMAIL_OTP' } })

    expect(asked.nextStep.signInStep).toBe('CONFIRM_SIGN_IN_WITH_EMAIL_CODE')
    expect(sent[1]!.body).toEqual({ ClientId: 'client-1', ChallengeName: 'SELECT_CHALLENGE', Session: 'session-0', ChallengeResponses: { USERNAME: 'a@example.com', ANSWER: 'EMAIL_OTP' } })
  })

  test('a wrong code keeps the challenge open under its new session', async () => {
    const { cognito } = await load()
    replies = [
      { ok: { ChallengeName: 'EMAIL_OTP', Session: 'session-1' } },
      { ok: { ChallengeName: 'EMAIL_OTP', Session: 'session-2' } },
      { ok: { AuthenticationResult: tokens() } },
    ]
    await cognito.signIn({ username: 'a@example.com', options: { authFlowType: 'USER_AUTH', preferredChallenge: 'EMAIL_OTP' } })

    const wrong = await cognito.confirmSignIn({ challengeResponse: '00000000' })
    expect(wrong).toEqual({ isSignedIn: false, nextStep: { signInStep: 'CONFIRM_SIGN_IN_WITH_EMAIL_CODE' } })

    expect((await cognito.confirmSignIn({ challengeResponse: '12345678' })).isSignedIn).toBe(true)
    expect(sent[2]!.body.Session).toBe('session-2')
  })

  test('a code with no sign-in in progress is refused without a call', async () => {
    const { cognito } = await load()

    expect((await rejection(cognito.confirmSignIn({ challengeResponse: '12345678' }))).name).toBe('SignInException')
    expect(sent).toEqual([])
  })
})

describe('sign-up', () => {
  test('without a password: confirm, then sign in from the confirmation\'s session', async () => {
    const { cognito, events } = await load()
    replies = [
      { ok: { UserConfirmed: false, UserSub: 'user-1', Session: 'signup-session' } },
      { ok: { Session: 'confirmed-session' } },
      { ok: { AuthenticationResult: tokens() } },
    ]

    const started = await cognito.signUp({ username: 'a@example.com', options: { userAttributes: { email: 'a@example.com' }, autoSignIn: { authFlowType: 'USER_AUTH' } } })
    expect(started).toEqual({ isSignUpComplete: false, userId: 'user-1', nextStep: { signUpStep: 'CONFIRM_SIGN_UP' } })
    expect(sent[0]!.body).toEqual({ ClientId: 'client-1', Username: 'a@example.com', UserAttributes: [{ Name: 'email', Value: 'a@example.com' }] })

    const confirmed = await cognito.confirmSignUp({ username: 'a@example.com', confirmationCode: '123456' })
    expect(confirmed).toEqual({ isSignUpComplete: true, nextStep: { signUpStep: 'COMPLETE_AUTO_SIGN_IN' } })
    expect(sent[1]!.body).toEqual({ ClientId: 'client-1', Username: 'a@example.com', ConfirmationCode: '123456', Session: 'signup-session' })

    expect((await cognito.autoSignIn()).isSignedIn).toBe(true)
    expect(sent[2]!.body).toEqual({ ClientId: 'client-1', AuthFlow: 'USER_AUTH', AuthParameters: { USERNAME: 'a@example.com' }, Session: 'confirmed-session' })
    expect(events).toEqual(['signedIn'])
  })

  test('with a password and no session from the pool: sign in with the password', async () => {
    const { cognito } = await load()
    replies = [
      { ok: { UserConfirmed: false, UserSub: 'user-1' } },
      { ok: {} },
      { ok: { AuthenticationResult: tokens() } },
    ]

    await cognito.signUp({ username: 'a@example.com', password: 'hunter2!', options: { userAttributes: { email: 'a@example.com' }, autoSignIn: true } })
    expect(sent[0]!.body.Password).toBe('hunter2!')
    await cognito.confirmSignUp({ username: 'a@example.com', confirmationCode: '123456' })
    expect(sent[1]!.body.Session).toBeUndefined()

    expect((await cognito.autoSignIn()).isSignedIn).toBe(true)
    expect(sent[2]!.body.AuthParameters).toEqual({ USERNAME: 'a@example.com', PREFERRED_CHALLENGE: 'PASSWORD', PASSWORD: 'hunter2!' })
  })

  test('autoSignIn with nothing confirmed is refused without a call', async () => {
    const { cognito } = await load()

    expect((await rejection(cognito.autoSignIn())).name).toBe('AutoSignInException')
    expect(sent).toEqual([])
  })

  test('an existing address throws UsernameExistsException', async () => {
    const { cognito } = await load()
    replies = [{ error: 'UsernameExistsException' }]

    expect((await rejection(cognito.signUp({ username: 'a@example.com', password: 'hunter2!' }))).name).toBe('UsernameExistsException')
  })
})

describe('the kept session', () => {
  test('survives a relaunch', async () => {
    const first = await load()
    replies = [{ ok: { AuthenticationResult: tokens() } }]
    await first.cognito.signIn({ username: 'a@example.com', password: 'hunter2!' })

    const second = await load()
    expect((await second.cognito.getCurrentUser()).userId).toBe('user-1')
    expect(sent.length).toBe(1)
  })

  test('refreshes an access token that is about to end, once for callers at the same moment', async () => {
    const { cognito, events } = await load()
    replies = [{ ok: { AuthenticationResult: tokens({ exp: Math.floor(Date.now() / 1000) + 30 }) } }]
    await cognito.signIn({ username: 'a@example.com', password: 'hunter2!' })
    const renewed = tokens({ refresh: null })
    replies = [{ ok: { AuthenticationResult: renewed } }]

    const [one, two] = await Promise.all([cognito.fetchAuthSession(), cognito.fetchAuthSession()])

    expect(sent.filter(call => call.body.AuthFlow === 'REFRESH_TOKEN_AUTH')).toEqual([{
      target: 'InitiateAuth',
      body: { ClientId: 'client-1', AuthFlow: 'REFRESH_TOKEN_AUTH', AuthParameters: { REFRESH_TOKEN: 'refresh-1' } },
    }])
    expect(one.tokens?.accessToken.toString()).toBe(renewed.AccessToken)
    expect(two.tokens?.accessToken.toString()).toBe(renewed.AccessToken)
    // The refresh answered no refresh token: the one in hand is kept.
    expect(JSON.parse(keychain.get('cognito.session')!).refreshToken).toBe('refresh-1')
    expect(events).toEqual(['signedIn', 'tokenRefresh'])
  })

  test('a refused refresh ends the session', async () => {
    const { cognito, events } = await load()
    replies = [{ ok: { AuthenticationResult: tokens({ exp: Math.floor(Date.now() / 1000) - 5 }) } }]
    await cognito.signIn({ username: 'a@example.com', password: 'hunter2!' })
    replies = [{ error: 'NotAuthorizedException', message: 'Refresh Token has been revoked' }]

    expect((await cognito.fetchAuthSession()).tokens).toBeUndefined()
    expect(keychain.has('cognito.session')).toBe(false)
    expect(events).toEqual(['signedIn', 'tokenRefresh_failure'])
  })

  test('a refresh that gets no reply leaves the session standing', async () => {
    const { cognito } = await load()
    const ending = tokens({ exp: Math.floor(Date.now() / 1000) + 30 })
    replies = [{ ok: { AuthenticationResult: ending } }]
    await cognito.signIn({ username: 'a@example.com', password: 'hunter2!' })
    replies = [{ offline: true }]

    expect((await cognito.fetchAuthSession()).tokens?.accessToken.toString()).toBe(ending.AccessToken)
    expect(keychain.has('cognito.session')).toBe(true)
  })

  test('sign-out forgets the session and revokes the refresh token', async () => {
    const { cognito, events } = await load()
    replies = [{ ok: { AuthenticationResult: tokens() } }, { ok: {} }]
    await cognito.signIn({ username: 'a@example.com', password: 'hunter2!' })

    await cognito.signOut()

    expect(sent[1]).toEqual({ target: 'RevokeToken', body: { ClientId: 'client-1', Token: 'refresh-1' } })
    expect(keychain.has('cognito.session')).toBe(false)
    expect(events).toEqual(['signedIn', 'signedOut'])
    expect((await rejection(cognito.getCurrentUser())).name).toBe('UserUnAuthenticatedException')
  })

  test('sign-out with nobody signed in makes no call', async () => {
    const { cognito, events } = await load()

    await cognito.signOut()

    expect(sent).toEqual([])
    expect(events).toEqual([])
  })

  test('deleting the account sends the access token and signs out', async () => {
    const { cognito, events } = await load()
    const kept = tokens()
    replies = [{ ok: { AuthenticationResult: kept } }, { ok: {} }]
    await cognito.signIn({ username: 'a@example.com', password: 'hunter2!' })

    await cognito.deleteUser()

    expect(sent[1]).toEqual({ target: 'DeleteUser', body: { AccessToken: kept.AccessToken } })
    expect(keychain.has('cognito.session')).toBe(false)
    expect(events).toEqual(['signedIn', 'signedOut'])
  })
})

describe('password reset', () => {
  test('asks for a code, then sets the password', async () => {
    const { cognito } = await load()
    replies = [{ ok: { CodeDeliveryDetails: { Destination: 'a***@e***' } } }, { ok: {} }]

    const asked = await cognito.resetPassword({ username: 'a@example.com' })
    expect(asked.nextStep).toEqual({ resetPasswordStep: 'CONFIRM_RESET_PASSWORD_WITH_CODE', codeDeliveryDetails: { destination: 'a***@e***' } })

    await cognito.confirmResetPassword({ username: 'a@example.com', confirmationCode: '123456', newPassword: 'hunter3!' })
    expect(sent[1]).toEqual({ target: 'ConfirmForgotPassword', body: { ClientId: 'client-1', Username: 'a@example.com', ConfirmationCode: '123456', Password: 'hunter3!' } })
  })
})

test('with no pool configured every call is refused before the network', async () => {
  const cognito = (await import(`../src/shims/aws-amplify/cognito.ts?${Math.random()}`)) as typeof import('../src/shims/aws-amplify/cognito')

  expect((await rejection(cognito.signIn({ username: 'a@example.com', password: 'x' }))).name).toBe('AuthUserPoolException')
  expect(sent).toEqual([])
})
