/**
 * The part of `aws-amplify/auth` the template uses, on Cognito's user-pool API with `fetch`.
 *
 * `aws-amplify` needs React Native native modules (`@aws-amplify/react-native`) that have no
 * NitroUI build. The template reaches it only through `client/features/auth/provider/cognitoClient.ts`,
 * and what that file asks for is a few JSON calls to the pool's regional endpoint by the public app
 * client's id. Each function here answers in Amplify's shape and throws an `Error` named for
 * Cognito's exception (`NotAuthorizedException`, `CodeMismatchException`, ...), which is what
 * `cognitoClient.ts` maps to its own errors.
 *
 * Where it differs from Amplify:
 *  - A password goes as the PASSWORD factor of the choice-based USER_AUTH flow, over TLS, instead of
 *    an SRP proof. The app client needs ALLOW_USER_AUTH and the pool PASSWORD as a first factor,
 *    which `scripts/create-cognito-pool.sh` sets for the email-code path anyway.
 *  - `signInWithRedirect` runs Cognito Managed Login / Hosted UI OAuth2 Authorization Code + PKCE
 *    (`S256`) over the system browser (`expo-web-browser` / `rn/authSession.ts`) and exchanges the
 *    code at `/oauth2/token` (`./oauth.ts`).
 *  - The session is one keychain item (`app-host`'s `SecureStore`). A code or sign-up in progress is
 *    held in memory, so after a relaunch the person asks for a new code, as with Amplify.
 */
import { SecureStore } from '@mrmeg/nitro-host'
import {
  buildLogoutUrl,
  normalizeOAuthConfig,
  openOAuthBrowser,
  refreshOAuthTokens,
  revokeOAuthToken,
  runSignInWithRedirect,
  type OAuthConfig,
  type SignInWithRedirectInput,
} from './oauth'

type Json = Record<string, unknown>

export interface AuthHubEvent {
  payload: { event: string; data?: unknown; message?: string }
}

const text = (value: unknown): string => (typeof value === 'string' ? value : '')
const record = (value: unknown): Json =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Json) : {}

// --- Configuration (`Amplify.configure`) ---------------------------------------------------------

let userPoolId = ''
let clientId = ''
let oauthConfig: OAuthConfig | null = null

export function configure(config: unknown): void {
  const cognito = record(record(record(config).Auth).Cognito)
  userPoolId = text(cognito.userPoolId)
  clientId = text(cognito.userPoolClientId)
  oauthConfig = normalizeOAuthConfig(record(cognito.loginWith).oauth)
}

export function getConfig(): Json {
  if (userPoolId === '') return {}
  return {
    Auth: {
      Cognito: {
        userPoolId: userPoolId,
        userPoolClientId: clientId,
        ...(oauthConfig === null ? null : { loginWith: { oauth: { ...oauthConfig } } }),
      },
    },
  }
}

// --- Hub (`aws-amplify/utils`) -------------------------------------------------------------------

const hubListeners = new Set<(event: AuthHubEvent) => void>()

export function listen(channel: string, listener: (event: AuthHubEvent) => void): () => void {
  if (channel !== 'auth') return () => {}
  hubListeners.add(listener)
  return () => {
    hubListeners.delete(listener)
  }
}

export function dispatch(event: string, data?: unknown, message?: string): void {
  const payload: AuthHubEvent['payload'] = { event: event }
  if (data !== undefined) payload.data = data
  if (message !== undefined) payload.message = message
  for (const listener of [...hubListeners]) listener({ payload })
}

// --- The pool's API ------------------------------------------------------------------------------

/** An error named as Amplify names it: Cognito's exception type. */
function named(name: string, message: string): Error {
  const error = new Error(message)
  error.name = name
  return error
}

const REQUEST_TIMEOUT_MS = 15000

/** One call to the pool. Resolves the reply's body; a refusal throws under Cognito's exception name. */
async function call(target: string, body: Json): Promise<Json> {
  // A pool id is `<region>_<id>`.
  const region = userPoolId.split('_')[0] ?? ''
  if (region === '' || clientId === '') {
    throw named('AuthUserPoolException', 'Auth UserPool not configured.')
  }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  let response: Awaited<ReturnType<typeof fetch>>
  try {
    response = await fetch(`https://cognito-idp.${region}.amazonaws.com/`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-amz-json-1.1',
        'X-Amz-Target': `AWSCognitoIdentityProviderService.${target}`,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    })
  } catch {
    throw named('NetworkError', 'A network error has occurred.')
  } finally {
    clearTimeout(timer)
  }
  const reply = record(await response.json().catch(() => ({})))
  if (response.ok) return reply
  // `__type` is "com.amazonaws...#UserNotFoundException" or the bare name.
  const type = text(reply.__type).split('#').pop() ?? ''
  throw named(type === '' ? 'UnknownError' : type, text(reply.message) || text(reply.Message) || 'The request failed.')
}

// --- The kept session ----------------------------------------------------------------------------

interface Kept {
  accessToken: string
  idToken: string
  refreshToken: string
  /** Epoch milliseconds, from the access token's `exp`; 0 when it could not be read. */
  expiresAt: number
  /** True when the session was issued through Cognito Managed Login OAuth2. */
  isOAuth?: boolean
}

const SESSION_KEY = 'cognito.session'
/** Refresh this long before the access token ends. */
const EARLY_MS = 60_000

/** Undefined until the keychain has been read; null when nobody is signed in. */
let session: Kept | null | undefined
let reading: Promise<Kept | null> | undefined
let refreshing: Promise<Kept | null> | undefined

const BASE64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'

/** base64url to text (UTF-8). Hermes on NitroUI has no `atob`. */
function decodeBase64Url(input: string): string {
  const bytes: number[] = []
  let bits = 0
  let held = 0
  for (const char of input) {
    const value = BASE64.indexOf(char === '+' ? '-' : char === '/' ? '_' : char)
    if (value < 0) continue
    held = (held << 6) | value
    bits += 6
    if (bits >= 8) {
      bits -= 8
      bytes.push((held >> bits) & 0xff)
    }
  }
  let out = ''
  for (let i = 0; i < bytes.length;) {
    const first = bytes[i++] as number
    let point = first
    let more = 0
    if (first >= 0xf0) { point = first & 0x07; more = 3 }
    else if (first >= 0xe0) { point = first & 0x0f; more = 2 }
    else if (first >= 0xc0) { point = first & 0x1f; more = 1 }
    while (more-- > 0 && i < bytes.length) point = (point << 6) | ((bytes[i++] as number) & 0x3f)
    out += String.fromCodePoint(point)
  }
  return out
}

/**
 * A JWT's payload, decoded only. Nothing here trusts it for access: the template's server verifies
 * the access token on every request. The app reads its own tokens for who is signed in and when the
 * access token ends, as Amplify does.
 */
function claims(token: string): Json {
  const part = token.split('.')[1]
  if (part === undefined || part === '') return {}
  try {
    return record(JSON.parse(decodeBase64Url(part)))
  } catch {
    return {}
  }
}

function read(): Promise<Kept | null> {
  if (session !== undefined) return Promise.resolve(session)
  reading ??= SecureStore.getItem(SESSION_KEY)
    .then((raw): Kept | null => {
      if (raw === undefined || raw === '') return null
      const kept = record(JSON.parse(raw))
      const accessToken = text(kept.accessToken)
      if (accessToken === '') return null
      return {
        accessToken: accessToken,
        idToken: text(kept.idToken),
        refreshToken: text(kept.refreshToken),
        expiresAt: typeof kept.expiresAt === 'number' ? kept.expiresAt : 0,
        ...(kept.isOAuth === true ? { isOAuth: true } : null),
      }
    })
    .catch(() => null)
    .then(kept => {
      // A sign-in that finished while the keychain was being read wins.
      if (session === undefined) session = kept
      reading = undefined
      return session
    })
  return reading
}

/** Keeps the tokens of an `AuthenticationResult`. False when the reply carries none. */
async function keep(result: unknown, refreshToken = '', isOAuth = false): Promise<boolean> {
  const tokens = record(result)
  const accessToken = text(tokens.AccessToken)
  const idToken = text(tokens.IdToken)
  if (accessToken === '' || idToken === '') return false
  const exp = claims(accessToken).exp
  const expiresIn = typeof tokens.ExpiresIn === 'number' && tokens.ExpiresIn > 0 ? tokens.ExpiresIn : 0
  session = {
    accessToken: accessToken,
    idToken: idToken,
    // A refresh answers no new refresh token: the one in hand stays.
    refreshToken: text(tokens.RefreshToken) || refreshToken,
    expiresAt: typeof exp === 'number' ? exp * 1000 : expiresIn > 0 ? Date.now() + expiresIn * 1000 : 0,
    ...(isOAuth ? { isOAuth: true } : null),
  }
  await SecureStore.setItem(SESSION_KEY, JSON.stringify(session))
  return true
}

async function forget(): Promise<void> {
  session = null
  await SecureStore.removeItem(SESSION_KEY).catch(() => {})
}

/** Renews the access token, one request at a time. Null when Cognito refused the refresh token. */
function refresh(seen: Kept): Promise<Kept | null> {
  refreshing ??= (async (): Promise<Kept | null> => {
    if (seen.refreshToken === '') {
      await forget()
      dispatch('tokenRefresh_failure')
      return null
    }
    try {
      if (seen.isOAuth === true && oauthConfig !== null && clientId !== '') {
        const renewed = await refreshOAuthTokens({
          domain: oauthConfig.domain,
          clientId: clientId,
          refreshToken: seen.refreshToken,
        })
        if (await keep(renewed, seen.refreshToken, true)) {
          dispatch('tokenRefresh')
          return session ?? null
        }
        return seen
      }
      const reply = await call('InitiateAuth', {
        ClientId: clientId,
        AuthFlow: 'REFRESH_TOKEN_AUTH',
        AuthParameters: { REFRESH_TOKEN: seen.refreshToken },
      })
      if (await keep(reply.AuthenticationResult, seen.refreshToken, seen.isOAuth === true)) {
        dispatch('tokenRefresh')
        return session ?? null
      }
      return seen
    } catch (error) {
      if (error instanceof Error && error.name === 'NotAuthorizedException') {
        await forget()
        dispatch('tokenRefresh_failure')
        return null
      }
      // No usable reply (offline, throttled): the session stands, and the server's 401 decides.
      return seen
    }
  })().finally(() => {
    refreshing = undefined
  })
  return refreshing
}

async function current(forceRefresh: boolean): Promise<Kept | null> {
  const kept = await read()
  if (kept === null) return null
  const due = kept.expiresAt > 0 && Date.now() >= kept.expiresAt - EARLY_MS
  return forceRefresh || due ? refresh(kept) : kept
}

function unauthenticated(): Error {
  return named('UserUnAuthenticatedException', 'User needs to be authenticated to call this API.')
}

// --- What is in progress -------------------------------------------------------------------------

/** An emailed sign-in code waiting to be typed: Cognito's `Session` for it. */
let challenge: { username: string; session: string } | undefined
/** A sign-up waiting for its confirmation code, and what signs the account in afterwards. */
let signingUp: { username: string; session: string; password: string | undefined } | undefined
/** What `autoSignIn` uses once the sign-up is confirmed. */
let confirmed: { username: string; session: string; password: string | undefined } | undefined

type SignInStep = 'DONE' | 'CONFIRM_SIGN_UP' | 'CONFIRM_SIGN_IN_WITH_EMAIL_CODE'

interface SignInOutput {
  isSignedIn: boolean
  nextStep: { signInStep: SignInStep }
}

const SIGNED_IN: SignInOutput = { isSignedIn: true, nextStep: { signInStep: 'DONE' } }

async function signedIn(result: unknown): Promise<boolean> {
  if (!(await keep(result))) return false
  challenge = undefined
  dispatch('signedIn')
  return true
}

// --- `aws-amplify/auth` --------------------------------------------------------------------------

export async function signIn(input: {
  username: string
  password?: string
  options?: { authFlowType?: string; preferredChallenge?: string }
}): Promise<SignInOutput> {
  const username = input.username
  const password = input.password
  challenge = undefined
  const emailCode = password === undefined || password === ''
  try {
    let step = await call('InitiateAuth', {
      ClientId: clientId,
      AuthFlow: 'USER_AUTH',
      AuthParameters: emailCode
        ? { USERNAME: username, PREFERRED_CHALLENGE: input.options?.preferredChallenge ?? 'EMAIL_OTP' }
        : { USERNAME: username, PREFERRED_CHALLENGE: 'PASSWORD', PASSWORD: password },
    })
    // The pool offers a list when the preferred factor is not the account's only one.
    if (text(step.ChallengeName) === 'SELECT_CHALLENGE') {
      const wanted = emailCode ? 'EMAIL_OTP' : 'PASSWORD'
      const offered = Array.isArray(step.AvailableChallenges) ? step.AvailableChallenges.map(String) : []
      if (!offered.includes(wanted)) {
        throw named('NotAuthorizedException', emailCode ? 'Email codes are not available for this account.' : 'Incorrect username or password.')
      }
      step = await call('RespondToAuthChallenge', {
        ClientId: clientId,
        ChallengeName: 'SELECT_CHALLENGE',
        Session: text(step.Session),
        ChallengeResponses: emailCode
          ? { USERNAME: username, ANSWER: 'EMAIL_OTP' }
          : { USERNAME: username, ANSWER: 'PASSWORD', PASSWORD: password },
      })
    }
    if (await signedIn(step.AuthenticationResult)) return SIGNED_IN
    if (text(step.ChallengeName) === 'EMAIL_OTP' && text(step.Session) !== '') {
      challenge = { username: username, session: text(step.Session) }
      return { isSignedIn: false, nextStep: { signInStep: 'CONFIRM_SIGN_IN_WITH_EMAIL_CODE' } }
    }
    throw named('SignInException', `Unsupported sign-in challenge: ${text(step.ChallengeName) || 'none'}`)
  } catch (error) {
    // Amplify answers this as a step, not an error.
    if (error instanceof Error && error.name === 'UserNotConfirmedException') {
      return { isSignedIn: false, nextStep: { signInStep: 'CONFIRM_SIGN_UP' } }
    }
    throw error
  }
}

export async function confirmSignIn(input: { challengeResponse: string }): Promise<SignInOutput> {
  const held = challenge
  if (held === undefined) {
    throw named('SignInException', 'There is no sign-in in progress. Request a new code and try again.')
  }
  const step = await call('RespondToAuthChallenge', {
    ClientId: clientId,
    ChallengeName: 'EMAIL_OTP',
    Session: held.session,
    ChallengeResponses: { USERNAME: held.username, EMAIL_OTP_CODE: input.challengeResponse },
  })
  if (await signedIn(step.AuthenticationResult)) return SIGNED_IN
  // A wrong code: Cognito issues the same challenge again under a new session.
  if (text(step.ChallengeName) === 'EMAIL_OTP' && text(step.Session) !== '') {
    challenge = { username: held.username, session: text(step.Session) }
    return { isSignedIn: false, nextStep: { signInStep: 'CONFIRM_SIGN_IN_WITH_EMAIL_CODE' } }
  }
  throw named('SignInException', `Unsupported sign-in challenge: ${text(step.ChallengeName) || 'none'}`)
}

export async function signInWithRedirect(input?: SignInWithRedirectInput): Promise<void> {
  if (oauthConfig === null || clientId === '') {
    const error = named(
      'OAuthNotConfigureException',
      'OAuth is not configured. Provide Auth.Cognito.loginWith.oauth in Amplify.configure().',
    )
    dispatch('signInWithRedirect_failure', error, error.message)
    throw error
  }
  challenge = undefined
  try {
    const tokens = await runSignInWithRedirect({
      oauth: oauthConfig,
      clientId: clientId,
      input: input,
    })
    const kept = await keep(tokens, '', true)
    if (!kept) {
      throw named('OAuthTokenExchangeException', 'OAuth token response did not include usable tokens.')
    }
    dispatch('signInWithRedirect')
    dispatch('signedIn')
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    dispatch('signInWithRedirect_failure', error, message)
    throw error
  }
}

export async function signUp(input: {
  username: string
  password?: string
  options?: { userAttributes?: Record<string, string | undefined>; autoSignIn?: unknown }
}): Promise<{ isSignUpComplete: boolean; userId: string | undefined; nextStep: { signUpStep: 'DONE' | 'CONFIRM_SIGN_UP' | 'COMPLETE_AUTO_SIGN_IN' } }> {
  signingUp = undefined
  confirmed = undefined
  const attributes = input.options?.userAttributes ?? {}
  const reply = await call('SignUp', {
    ClientId: clientId,
    Username: input.username,
    UserAttributes: Object.keys(attributes)
      .filter(name => attributes[name] !== undefined)
      .map(name => ({ Name: name, Value: attributes[name] })),
    // Left out entirely for an account with no password.
    ...(input.password === undefined ? null : { Password: input.password }),
  })
  const pending = { username: input.username, session: text(reply.Session), password: input.password }
  const userId = text(reply.UserSub) || undefined
  if (reply.UserConfirmed === true) {
    confirmed = pending
    return { isSignUpComplete: true, userId: userId, nextStep: { signUpStep: input.options?.autoSignIn === undefined ? 'DONE' : 'COMPLETE_AUTO_SIGN_IN' } }
  }
  signingUp = pending
  return { isSignUpComplete: false, userId: userId, nextStep: { signUpStep: 'CONFIRM_SIGN_UP' } }
}

export async function confirmSignUp(input: {
  username: string
  confirmationCode: string
}): Promise<{ isSignUpComplete: boolean; nextStep: { signUpStep: 'DONE' | 'COMPLETE_AUTO_SIGN_IN' } }> {
  const held = signingUp?.username === input.username ? signingUp : undefined
  const reply = await call('ConfirmSignUp', {
    ClientId: clientId,
    Username: input.username,
    ConfirmationCode: input.confirmationCode,
    // With the sign-up's session, the confirmation answers one that signs the account in.
    ...(held !== undefined && held.session !== '' ? { Session: held.session } : null),
  })
  signingUp = undefined
  const session = text(reply.Session)
  if (session !== '' || held?.password !== undefined) {
    confirmed = { username: input.username, session: session, password: held?.password }
    return { isSignUpComplete: true, nextStep: { signUpStep: 'COMPLETE_AUTO_SIGN_IN' } }
  }
  return { isSignUpComplete: true, nextStep: { signUpStep: 'DONE' } }
}

export async function autoSignIn(): Promise<SignInOutput> {
  const held = confirmed
  confirmed = undefined
  if (held === undefined) {
    throw named('AutoSignInException', 'The autoSignIn flow has not started, or has been cancelled/completed.')
  }
  if (held.session !== '') {
    const reply = await call('InitiateAuth', {
      ClientId: clientId,
      AuthFlow: 'USER_AUTH',
      AuthParameters: { USERNAME: held.username },
      Session: held.session,
    })
    if (await signedIn(reply.AuthenticationResult)) return SIGNED_IN
  }
  if (held.password !== undefined) return signIn({ username: held.username, password: held.password })
  throw named('AutoSignInException', 'The account could not be signed in after confirmation.')
}

export async function resendSignUpCode(input: { username: string }): Promise<{ destination: string | undefined }> {
  const reply = await call('ResendConfirmationCode', { ClientId: clientId, Username: input.username })
  return { destination: text(record(reply.CodeDeliveryDetails).Destination) || undefined }
}

export async function resetPassword(input: { username: string }): Promise<{
  isPasswordReset: boolean
  nextStep: { resetPasswordStep: 'CONFIRM_RESET_PASSWORD_WITH_CODE'; codeDeliveryDetails: { destination: string | undefined } }
}> {
  const reply = await call('ForgotPassword', { ClientId: clientId, Username: input.username })
  return {
    isPasswordReset: false,
    nextStep: {
      resetPasswordStep: 'CONFIRM_RESET_PASSWORD_WITH_CODE',
      codeDeliveryDetails: { destination: text(record(reply.CodeDeliveryDetails).Destination) || undefined },
    },
  }
}

export async function confirmResetPassword(input: { username: string; confirmationCode: string; newPassword: string }): Promise<void> {
  await call('ConfirmForgotPassword', {
    ClientId: clientId,
    Username: input.username,
    ConfirmationCode: input.confirmationCode,
    Password: input.newPassword,
  })
}

export async function signOut(options?: {
  global?: boolean
  oauth?: { redirectUrl?: string }
}): Promise<void> {
  challenge = undefined
  signingUp = undefined
  confirmed = undefined
  const kept = await read()
  if (kept === null) return
  await forget()
  dispatch('signedOut')
  if (options?.global === true && kept.accessToken !== '' && userPoolId !== '') {
    await call('GlobalSignOut', { AccessToken: kept.accessToken }).catch(() => {})
  }
  if (kept.refreshToken !== '') {
    if (kept.isOAuth === true && oauthConfig !== null && clientId !== '') {
      await revokeOAuthToken({
        domain: oauthConfig.domain,
        clientId: clientId,
        token: kept.refreshToken,
      }).catch(() => {})
    } else {
      // The person is signed out here whatever the pool answers.
      await call('RevokeToken', { ClientId: clientId, Token: kept.refreshToken }).catch(() => {})
    }
  }
  if (kept.isOAuth === true && options?.global === true && oauthConfig !== null && clientId !== '') {
    const logoutUri = options.oauth?.redirectUrl || oauthConfig.redirectSignOut[0]
    if (logoutUri !== undefined && logoutUri !== '') {
      const logoutUrl = buildLogoutUrl({
        domain: oauthConfig.domain,
        clientId: clientId,
        logoutUri: logoutUri,
      })
      await openOAuthBrowser(logoutUrl, logoutUri).catch(() => {})
    }
  }
}

export async function deleteUser(): Promise<void> {
  const kept = await current(false)
  if (kept === null) throw unauthenticated()
  await call('DeleteUser', { AccessToken: kept.accessToken })
  await forget()
  dispatch('signedOut')
}

export async function getCurrentUser(): Promise<{ userId: string; username: string; signInDetails: { loginId: string | undefined } }> {
  const kept = await read()
  if (kept === null) throw unauthenticated()
  const id = claims(kept.idToken)
  const userId = text(id.sub)
  return {
    userId: userId,
    username: text(id['cognito:username']) || userId,
    signInDetails: { loginId: text(id.email) || undefined },
  }
}

interface Token {
  payload: Json
  toString(): string
}

function token(value: string): Token {
  return { payload: claims(value), toString: () => value }
}

export async function fetchAuthSession(options?: { forceRefresh?: boolean }): Promise<{
  tokens: { accessToken: Token; idToken: Token } | undefined
  userSub: string | undefined
}> {
  const kept = await current(options?.forceRefresh === true)
  if (kept === null) return { tokens: undefined, userSub: undefined }
  const accessToken = token(kept.accessToken)
  return {
    tokens: { accessToken: accessToken, idToken: token(kept.idToken) },
    userSub: text(accessToken.payload.sub) || undefined,
  }
}

function unavailable(what: string): () => Promise<never> {
  return () => Promise.reject(named('NotImplemented', `${what} is not available on NitroUI.`))
}

// Not called by the template (`cognitoClient.ts` names every call it makes).
export const updatePassword = unavailable('updatePassword')
export const updateUserAttributes = unavailable('updateUserAttributes')
export const fetchUserAttributes = unavailable('fetchUserAttributes')
