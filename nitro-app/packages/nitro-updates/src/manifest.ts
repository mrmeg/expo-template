/**
 * Node / Bun manifest utilities: re-exports the Hermes-safe validator & watchdog
 * state machine from `./manifestCore` alongside `node:crypto` Ed25519 and SHA-256 helpers
 * for the CLI and automated tests.
 */
import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, sign, verify, type KeyObject } from 'node:crypto'
import { createReadStream } from 'node:fs'

export * from './manifestCore'

/** ASN.1 SPKI header prepended to a 32-byte raw Ed25519 public key (12 bytes). */
export const ED25519_SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex')

/** ASN.1 PKCS8 header prepended to a 32-byte raw Ed25519 private seed (16 bytes). */
export const ED25519_PKCS8_PREFIX = Buffer.from('302e020100300506032b657004220420', 'hex')

export interface GeneratedKeyPair {
  /** PEM-encoded PKCS8 Ed25519 private key (keep secret). */
  privateKeyPem: string
  /** PEM-encoded SPKI Ed25519 public key. */
  publicKeyPem: string
  /** Raw 32-byte Ed25519 public key encoded as base64 (pass to `configureUpdates`). */
  publicKeyBase64: string
  /** Raw 32-byte Ed25519 private seed encoded as base64. */
  privateKeyBase64: string
}

/** Generates a fresh Ed25519 signing key pair for OTA manifests. */
export function generateEd25519KeyPair(): GeneratedKeyPair {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519')
  const spkiDer = publicKey.export({ format: 'der', type: 'spki' })
  const pkcs8Der = privateKey.export({ format: 'der', type: 'pkcs8' })
  const rawPublic = spkiDer.subarray(spkiDer.length - 32)
  const rawPrivate = pkcs8Der.subarray(pkcs8Der.length - 32)
  return {
    privateKeyPem: privateKey.export({ format: 'pem', type: 'pkcs8' }).toString(),
    publicKeyPem: publicKey.export({ format: 'pem', type: 'spki' }).toString(),
    publicKeyBase64: rawPublic.toString('base64'),
    privateKeyBase64: rawPrivate.toString('base64'),
  }
}

/** Parses an Ed25519 public key from PEM, 32-byte raw base64, or 44-byte SPKI DER base64. */
export function parseEd25519PublicKey(keyInput: string): KeyObject {
  const trimmed = keyInput.trim()
  if (trimmed.includes('BEGIN PUBLIC KEY')) {
    return createPublicKey(trimmed)
  }
  const cleaned = trimmed.replace(/\s+/g, '')
  const decoded = Buffer.from(cleaned, 'base64')
  if (decoded.length === 32) {
    return createPublicKey({
      key: Buffer.concat([ED25519_SPKI_PREFIX, decoded]),
      format: 'der',
      type: 'spki',
    })
  }
  if (decoded.length === 44 && decoded.subarray(0, ED25519_SPKI_PREFIX.length).equals(ED25519_SPKI_PREFIX)) {
    return createPublicKey({
      key: decoded,
      format: 'der',
      type: 'spki',
    })
  }
  throw new Error(`Invalid Ed25519 public key: expected PEM, 32-byte raw base64, or 44-byte SPKI DER base64 (got ${decoded.length} bytes).`)
}

/** Extracts the canonical raw 32-byte base64 public key from PEM or base64 input. */
export function extractRawEd25519PublicKeyBase64(keyInput: string): string {
  const keyObj = parseEd25519PublicKey(keyInput)
  const spkiDer = keyObj.export({ format: 'der', type: 'spki' })
  return spkiDer.subarray(spkiDer.length - 32).toString('base64')
}

/** Parses an Ed25519 private key from PEM, 32-byte raw seed base64, or 48-byte PKCS8 DER base64. */
export function parseEd25519PrivateKey(keyInput: string): KeyObject {
  const trimmed = keyInput.trim()
  if (trimmed.includes('BEGIN PRIVATE KEY')) {
    return createPrivateKey(trimmed)
  }
  const cleaned = trimmed.replace(/\s+/g, '')
  const decoded = Buffer.from(cleaned, 'base64')
  if (decoded.length === 32) {
    return createPrivateKey({
      key: Buffer.concat([ED25519_PKCS8_PREFIX, decoded]),
      format: 'der',
      type: 'pkcs8',
    })
  }
  if (decoded.length === 48 && decoded.subarray(0, ED25519_PKCS8_PREFIX.length).equals(ED25519_PKCS8_PREFIX)) {
    return createPrivateKey({
      key: decoded,
      format: 'der',
      type: 'pkcs8',
    })
  }
  throw new Error(`Invalid Ed25519 private key: expected PEM, 32-byte seed base64, or 48-byte PKCS8 DER base64 (got ${decoded.length} bytes).`)
}

/** Signs exact message bytes with Ed25519 and returns the raw 64-byte signature as base64. */
export function signBytesEd25519(message: Uint8Array | string, privateKeyInput: string): string {
  const key = parseEd25519PrivateKey(privateKeyInput)
  const payload = typeof message === 'string' ? Buffer.from(message, 'utf8') : Buffer.from(message)
  return sign(null, payload, key).toString('base64')
}

/** Verifies a base64 Ed25519 signature over exact message bytes. Returns `false` on any mismatch or malformed signature. */
export function verifyEd25519Signature(
  message: Uint8Array | string,
  signatureBase64: string,
  publicKeyInput: string,
): boolean {
  try {
    const key = parseEd25519PublicKey(publicKeyInput)
    const sigBytes = Buffer.from(signatureBase64.replace(/\s+/g, ''), 'base64')
    if (sigBytes.length !== 64) return false
    const payload = typeof message === 'string' ? Buffer.from(message, 'utf8') : Buffer.from(message)
    return verify(null, payload, key, sigBytes)
  } catch {
    return false
  }
}

/** Computes lowercase hex SHA-256 of bytes or a UTF-8 string. */
export function sha256Hex(data: Uint8Array | string): string {
  const hash = createHash('sha256')
  if (typeof data === 'string') {
    hash.update(data, 'utf8')
  } else {
    hash.update(data)
  }
  return hash.digest('hex')
}

/** Streams a file from disk and returns its lowercase hex SHA-256 digest and exact byte size. */
export async function sha256FileHex(filePath: string): Promise<{ sha256: string; size: number }> {
  return new Promise((resolvePromise, rejectPromise) => {
    const hash = createHash('sha256')
    let size = 0
    const stream = createReadStream(filePath)
    stream.on('data', (chunk: Buffer | string) => {
      const buf = typeof chunk === 'string' ? Buffer.from(chunk) : chunk
      hash.update(buf)
      size += buf.length
    })
    stream.on('end', () => {
      resolvePromise({ sha256: hash.digest('hex'), size })
    })
    stream.on('error', rejectPromise)
  })
}

/** Verifies a file on disk against its expected SHA-256 digest and optional exact byte length. */
export async function verifyFileSha256(
  filePath: string,
  expectedSha256: string,
  expectedSize?: number,
): Promise<{ ok: boolean; actualSha256: string; actualSize: number; reason?: string }> {
  const { sha256, size } = await sha256FileHex(filePath)
  const normalizedExpected = expectedSha256.trim().toLowerCase()
  if (expectedSize !== undefined && size !== expectedSize) {
    return {
      ok: false,
      actualSha256: sha256,
      actualSize: size,
      reason: `Size mismatch: expected ${expectedSize} bytes, got ${size} bytes.`,
    }
  }
  if (sha256 !== normalizedExpected) {
    return {
      ok: false,
      actualSha256: sha256,
      actualSize: size,
      reason: `SHA-256 mismatch: expected ${normalizedExpected}, got ${sha256}.`,
    }
  }
  return { ok: true, actualSha256: sha256, actualSize: size }
}
