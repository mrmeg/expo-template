/**
 * Cognito Managed Login / Hosted UI OAuth2 Authorization Code + PKCE (`S256`) helpers.
 *
 * Pure TypeScript (including FIPS 180-4 SHA-256 and base64url) so PKCE runs identically
 * in Hermes (which has no `crypto.subtle`, `TextEncoder`, or `btoa`) and in Bun tests.
 */
import type { AuthSessionResult } from '~/rn/authSession'

type Json = Record<string, unknown>

export interface OAuthConfig {
  domain: string
  scopes: string[]
  responseType: string
  redirectSignIn: string[]
  redirectSignOut: string[]
}

export type OAuthProvider = 'Google' | 'Apple' | 'Facebook' | 'Amazon' | { custom: string }

export interface SignInWithRedirectInput {
  provider?: OAuthProvider
  customState?: string
  options?: {
    preferPrivateSession?: boolean
    lang?: string
    prompt?: string
    loginHint?: string
  }
}

export interface OAuthTokenResult {
  AccessToken: string
  IdToken: string
  RefreshToken: string
  ExpiresIn: number
}

export interface ParsedCallback {
  code?: string
  state?: string
  error?: string
  errorDescription?: string
}

export type AuthSessionOpener = (
  url: string,
  redirectUrl?: string,
) => Promise<AuthSessionResult | { type: string; url?: string }>

const REQUEST_TIMEOUT_MS = 15_000

const text = (value: unknown): string => (typeof value === 'string' ? value : '')
const record = (value: unknown): Json =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Json) : {}

function namedError(name: string, message: string): Error {
  const error = new Error(message)
  error.name = name
  return error
}

// --- Pure-TS UTF-8, Base64URL, SHA-256 (FIPS 180-4), and CSPRNG fallback -------------------------

export function utf8Bytes(input: string): Uint8Array {
  const out: number[] = []
  for (let i = 0; i < input.length; i++) {
    let code = input.charCodeAt(i)
    if (code >= 0xd800 && code <= 0xdbff && i + 1 < input.length) {
      const next = input.charCodeAt(i + 1)
      if (next >= 0xdc00 && next <= 0xdfff) {
        code = 0x10000 + ((code - 0xd800) << 10) + (next - 0xdc00)
        i++
      }
    }
    if (code < 0x80) {
      out.push(code)
    } else if (code < 0x800) {
      out.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f))
    } else if (code < 0x10000) {
      out.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f))
    } else {
      out.push(
        0xf0 | (code >> 18),
        0x80 | ((code >> 12) & 0x3f),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f),
      )
    }
  }
  return new Uint8Array(out)
}

const BASE64URL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'

export function base64UrlEncode(bytes: Uint8Array): string {
  let out = ''
  const len = bytes.length
  for (let i = 0; i < len; i += 3) {
    const a = bytes[i]!
    const hasB = i + 1 < len
    const hasC = i + 2 < len
    const b = hasB ? bytes[i + 1]! : 0
    const c = hasC ? bytes[i + 2]! : 0
    const triple = (a << 16) | (b << 8) | c
    out += BASE64URL[(triple >> 18) & 63]!
    out += BASE64URL[(triple >> 12) & 63]!
    if (hasB) out += BASE64URL[(triple >> 6) & 63]!
    if (hasC) out += BASE64URL[triple & 63]!
  }
  return out
}

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
])

function rotr(value: number, bits: number): number {
  return (value >>> bits) | (value << (32 - bits))
}

/** Pure TypeScript SHA-256 (FIPS 180-4). */
export function sha256(message: Uint8Array): Uint8Array {
  const bitLen = message.length * 8
  const paddedLen = Math.ceil((message.length + 9) / 64) * 64
  const padded = new Uint8Array(paddedLen)
  padded.set(message)
  padded[message.length] = 0x80

  const view = new DataView(padded.buffer)
  const highBits = Math.floor(bitLen / 0x100000000)
  const lowBits = bitLen >>> 0
  view.setUint32(paddedLen - 8, highBits, false)
  view.setUint32(paddedLen - 4, lowBits, false)

  let h0 = 0x6a09e667
  let h1 = 0xbb67ae85
  let h2 = 0x3c6ef372
  let h3 = 0xa54ff53a
  let h4 = 0x510e527f
  let h5 = 0x9b05688c
  let h6 = 0x1f83d9ab
  let h7 = 0x5be0cd19

  const w = new Uint32Array(64)

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false)
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15]!, 7) ^ rotr(w[i - 15]!, 18) ^ (w[i - 15]! >>> 3)
      const s1 = rotr(w[i - 2]!, 17) ^ rotr(w[i - 2]!, 19) ^ (w[i - 2]! >>> 10)
      w[i] = (w[i - 16]! + s0 + w[i - 7]! + s1) >>> 0
    }

    let a = h0
    let b = h1
    let c = h2
    let d = h3
    let e = h4
    let f = h5
    let g = h6
    let h = h7

    for (let i = 0; i < 64; i++) {
      const s1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)
      const ch = (e & f) ^ (~e & g)
      const temp1 = (h + s1 + ch + SHA256_K[i]! + w[i]!) >>> 0
      const s0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)
      const maj = (a & b) ^ (a & c) ^ (b & c)
      const temp2 = (s0 + maj) >>> 0

      h = g
      g = f
      f = e
      e = (d + temp1) >>> 0
      d = c
      c = b
      b = a
      a = (temp1 + temp2) >>> 0
    }

    h0 = (h0 + a) >>> 0
    h1 = (h1 + b) >>> 0
    h2 = (h2 + c) >>> 0
    h3 = (h3 + d) >>> 0
    h4 = (h4 + e) >>> 0
    h5 = (h5 + f) >>> 0
    h6 = (h6 + g) >>> 0
    h7 = (h7 + h) >>> 0
  }

  const digest = new Uint8Array(32)
  const out = new DataView(digest.buffer)
  out.setUint32(0, h0, false)
  out.setUint32(4, h1, false)
  out.setUint32(8, h2, false)
  out.setUint32(12, h3, false)
  out.setUint32(16, h4, false)
  out.setUint32(20, h5, false)
  out.setUint32(24, h6, false)
  out.setUint32(28, h7, false)
  return digest
}

let entropyCounter = 0

export function randomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length)
  const cryptoObj = (globalThis as { crypto?: { getRandomValues?: (arr: Uint8Array) => Uint8Array } }).crypto
  if (typeof cryptoObj?.getRandomValues === 'function') {
    cryptoObj.getRandomValues(bytes)
    return bytes
  }
  // Fallback when Hermes does not expose `crypto.getRandomValues`: mix available runtime entropy via SHA-256.
  let offset = 0
  while (offset < length) {
    entropyCounter++
    const perf = typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : 0
    const seed = `${Date.now()}:${perf}:${Math.random()}:${Math.random()}:${entropyCounter}`
    const block = sha256(utf8Bytes(seed))
    const take = Math.min(block.length, length - offset)
    bytes.set(block.subarray(0, take), offset)
    offset += take
  }
  return bytes
}

export function generateCodeVerifier(byteLength = 32): string {
  return base64UrlEncode(randomBytes(byteLength))
}

export function computeCodeChallenge(codeVerifier: string): string {
  return base64UrlEncode(sha256(utf8Bytes(codeVerifier)))
}

export async function computeCodeChallengeAsync(codeVerifier: string): Promise<string> {
  const subtle = (
    globalThis as {
      crypto?: { subtle?: { digest?: (algorithm: string, data: ArrayBuffer) => Promise<ArrayBuffer> } }
    }
  ).crypto?.subtle
  if (typeof subtle?.digest === 'function') {
    try {
      const data = utf8Bytes(codeVerifier)
      const digest = await subtle.digest('SHA-256', data.buffer as ArrayBuffer)
      return base64UrlEncode(new Uint8Array(digest))
    } catch {
      // Fall back to pure-TS SHA-256 if subtle rejects (e.g. non-secure context).
    }
  }
  return computeCodeChallenge(codeVerifier)
}

export function generateState(byteLength = 32): string {
  return base64UrlEncode(randomBytes(byteLength))
}

// --- Configuration & URL helpers -----------------------------------------------------------------

function toStringList(value: unknown): string[] {
  if (typeof value === 'string') {
    const trimmed = value.trim()
    return trimmed === '' ? [] : [trimmed]
  }
  if (Array.isArray(value)) {
    return value.map(item => (typeof item === 'string' ? item.trim() : '')).filter(Boolean)
  }
  return []
}

export function normalizeOAuthConfig(raw: unknown): OAuthConfig | null {
  const oauth = record(raw)
  const domain = text(oauth.domain).trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '')
  if (domain === '') return null
  const redirectSignIn = toStringList(oauth.redirectSignIn)
  if (redirectSignIn.length === 0) return null
  const redirectSignOut = toStringList(oauth.redirectSignOut)
  const scopes = toStringList(oauth.scopes)
  return {
    domain,
    scopes: scopes.length > 0 ? scopes : ['openid', 'email', 'profile'],
    responseType: text(oauth.responseType) || 'code',
    redirectSignIn,
    redirectSignOut: redirectSignOut.length > 0 ? redirectSignOut : redirectSignIn,
  }
}

export function resolveIdentityProvider(provider?: OAuthProvider): string | undefined {
  if (provider === undefined) return undefined
  if (typeof provider === 'string') {
    switch (provider) {
      case 'Google':
        return 'Google'
      case 'Apple':
        return 'SignInWithApple'
      case 'Facebook':
        return 'Facebook'
      case 'Amazon':
        return 'LoginWithAmazon'
      default:
        return provider
    }
  }
  const custom = text(provider.custom).trim()
  return custom === '' ? undefined : custom
}

function encodeQuery(params: Record<string, string | undefined>): string {
  const pairs: string[] = []
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === '') continue
    pairs.push(`${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
  }
  return pairs.join('&')
}

export function buildAuthorizeUrl(params: {
  domain: string
  clientId: string
  redirectUri: string
  scopes: readonly string[]
  codeChallenge: string
  state: string
  identityProvider?: string
  lang?: string
  prompt?: string
  loginHint?: string
}): string {
  const query = encodeQuery({
    response_type: 'code',
    client_id: params.clientId,
    redirect_uri: params.redirectUri,
    scope: params.scopes.join(' '),
    code_challenge: params.codeChallenge,
    code_challenge_method: 'S256',
    state: params.state,
    identity_provider: params.identityProvider,
    lang: params.lang,
    prompt: params.prompt,
    login_hint: params.loginHint,
  })
  return `https://${params.domain}/oauth2/authorize?${query}`
}

export function buildLogoutUrl(params: {
  domain: string
  clientId: string
  logoutUri: string
}): string {
  const query = encodeQuery({
    client_id: params.clientId,
    logout_uri: params.logoutUri,
  })
  return `https://${params.domain}/logout?${query}`
}

function decodeFormComponent(raw: string): string {
  try {
    return decodeURIComponent(raw.replace(/\+/g, ' '))
  } catch {
    return raw
  }
}

function parseQueryString(qs: string): Record<string, string> {
  const params: Record<string, string> = {}
  if (qs === '') return params
  for (const part of qs.split('&')) {
    if (part === '') continue
    const eq = part.indexOf('=')
    if (eq === -1) {
      params[decodeFormComponent(part)] = ''
    } else {
      params[decodeFormComponent(part.slice(0, eq))] = decodeFormComponent(part.slice(eq + 1))
    }
  }
  return params
}

/** Parses OAuth callback params from custom-scheme or https redirect URLs. */
export function parseOAuthCallbackUrl(url: string): ParsedCallback {
  const hashIdx = url.indexOf('#')
  const beforeHash = hashIdx === -1 ? url : url.slice(0, hashIdx)
  const fragment = hashIdx === -1 ? '' : url.slice(hashIdx + 1)
  const queryIdx = beforeHash.indexOf('?')
  const query = queryIdx === -1 ? '' : beforeHash.slice(queryIdx + 1)

  const parsed = query !== '' ? parseQueryString(query) : parseQueryString(fragment)
  return {
    code: parsed.code || undefined,
    state: parsed.state || undefined,
    error: parsed.error || undefined,
    errorDescription: parsed.error_description || undefined,
  }
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  }
  return diff === 0
}

// --- Token endpoint calls ------------------------------------------------------------------------

async function postForm(url: string, params: Record<string, string>): Promise<{ ok: boolean; status: number; body: Json }> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  let response: Awaited<ReturnType<typeof fetch>>
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: encodeQuery(params),
      signal: controller.signal,
    })
  } catch {
    throw namedError('NetworkError', 'A network error has occurred.')
  } finally {
    clearTimeout(timer)
  }
  const body = record(await response.json().catch(() => ({})))
  return { ok: response.ok, status: response.status, body }
}

export async function exchangeAuthorizationCode(params: {
  domain: string
  clientId: string
  code: string
  redirectUri: string
  codeVerifier: string
}): Promise<OAuthTokenResult> {
  const { ok, body } = await postForm(`https://${params.domain}/oauth2/token`, {
    grant_type: 'authorization_code',
    client_id: params.clientId,
    code: params.code,
    redirect_uri: params.redirectUri,
    code_verifier: params.codeVerifier,
  })
  if (!ok) {
    const code = text(body.error)
    const description = text(body.error_description) || code || 'Failed to exchange authorization code.'
    throw namedError(code === 'invalid_grant' ? 'NotAuthorizedException' : 'OAuthTokenExchangeException', description)
  }
  const accessToken = text(body.access_token)
  const idToken = text(body.id_token)
  if (accessToken === '' || idToken === '') {
    throw namedError('OAuthTokenExchangeException', 'Token response was missing access_token or id_token.')
  }
  return {
    AccessToken: accessToken,
    IdToken: idToken,
    RefreshToken: text(body.refresh_token),
    ExpiresIn: typeof body.expires_in === 'number' ? body.expires_in : 0,
  }
}

export async function refreshOAuthTokens(params: {
  domain: string
  clientId: string
  refreshToken: string
}): Promise<OAuthTokenResult> {
  const { ok, body } = await postForm(`https://${params.domain}/oauth2/token`, {
    grant_type: 'refresh_token',
    client_id: params.clientId,
    refresh_token: params.refreshToken,
  })
  if (!ok) {
    const code = text(body.error)
    const description = text(body.error_description) || code || 'Failed to refresh OAuth session.'
    if (code === 'invalid_grant' || code === 'unauthorized_client') {
      throw namedError('NotAuthorizedException', description)
    }
    throw namedError('OAuthTokenRefreshException', description)
  }
  const accessToken = text(body.access_token)
  const idToken = text(body.id_token)
  return {
    AccessToken: accessToken,
    IdToken: idToken,
    RefreshToken: text(body.refresh_token),
    ExpiresIn: typeof body.expires_in === 'number' ? body.expires_in : 0,
  }
}

export async function revokeOAuthToken(params: {
  domain: string
  clientId: string
  token: string
}): Promise<void> {
  await postForm(`https://${params.domain}/oauth2/revoke`, {
    token: params.token,
    client_id: params.clientId,
  })
}

// --- Browser session hand-off (lazy bridge to `expo-web-browser` / `rn/authSession.ts`) ----------

let customAuthSessionOpener: AuthSessionOpener | undefined

/** Test hook to supply a custom browser opener without loading native NitroUI modules. */
export function setAuthSessionOpener(opener?: AuthSessionOpener): void {
  customAuthSessionOpener = opener
}

export async function openOAuthBrowser(url: string, redirectUrl?: string): Promise<{ type: string; url?: string }> {
  if (customAuthSessionOpener !== undefined) {
    return customAuthSessionOpener(url, redirectUrl)
  }
  const webBrowser = await import('../expo-web-browser')
  return webBrowser.openAuthSessionAsync(url, redirectUrl)
}

export async function runSignInWithRedirect(params: {
  oauth: OAuthConfig
  clientId: string
  input?: SignInWithRedirectInput
}): Promise<OAuthTokenResult> {
  const { oauth, clientId, input } = params
  const redirectUri = oauth.redirectSignIn[0]
  if (redirectUri === undefined || redirectUri === '') {
    throw namedError('OAuthNotConfigureException', 'OAuth redirectSignIn URI is not configured.')
  }

  const codeVerifier = generateCodeVerifier()
  const codeChallenge = await computeCodeChallengeAsync(codeVerifier)
  const state = generateState()
  const identityProvider = resolveIdentityProvider(input?.provider)

  const authorizeUrl = buildAuthorizeUrl({
    domain: oauth.domain,
    clientId,
    redirectUri,
    scopes: oauth.scopes,
    codeChallenge,
    state,
    identityProvider,
    lang: input?.options?.lang,
    prompt: input?.options?.prompt,
    loginHint: input?.options?.loginHint,
  })

  const result = await openOAuthBrowser(authorizeUrl, redirectUri)
  if (result.type !== 'success' || typeof result.url !== 'string' || result.url === '') {
    throw namedError('UserCancelledException', 'The user cancelled the sign-in flow.')
  }

  const callback = parseOAuthCallbackUrl(result.url)
  if (callback.error !== undefined) {
    const message = callback.errorDescription || callback.error
    throw namedError(
      callback.error === 'access_denied' ? 'UserCancelledException' : 'OAuthSignInException',
      message,
    )
  }

  if (callback.state === undefined || !constantTimeEqual(callback.state, state)) {
    throw namedError('OAuthStateMismatchException', 'OAuth state parameter did not match.')
  }

  if (callback.code === undefined || callback.code === '') {
    throw namedError('OAuthSignInException', 'OAuth callback did not include an authorization code.')
  }

  return exchangeAuthorizationCode({
    domain: oauth.domain,
    clientId,
    code: callback.code,
    redirectUri,
    codeVerifier,
  })
}
