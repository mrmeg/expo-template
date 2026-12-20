import { afterEach, describe, expect, it } from 'bun:test'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  checkManifestCompatibility,
  ED25519_SPKI_PREFIX,
  extractRawEd25519PublicKeyBase64,
  generateEd25519KeyPair,
  ManifestValidationError,
  parseManifestJson,
  resolveManifestAssetUrl,
  safeValidateManifest,
  sha256FileHex,
  sha256Hex,
  signBytesEd25519,
  validateManifest,
  verifyEd25519Signature,
  verifyFileSha256,
  type UpdateManifest,
} from '../src/manifest'

const SAMPLE_SHA256 = 'a'.repeat(64)
const SAMPLE_FRAMEWORK_ID = 'b'.repeat(64)
const OTHER_FRAMEWORK_ID = 'c'.repeat(64)

function makeValidManifest(overrides: Partial<Record<string, unknown>> = {}): Record<string, unknown> {
  return {
    schemaVersion: 1,
    id: 'update-2026-12-20-001',
    runtimeVersion: '1.0.0',
    frameworkId: SAMPLE_FRAMEWORK_ID,
    channel: 'production',
    platform: 'ios',
    createdAt: '2026-12-20T18:00:00.000Z',
    directive: 'update',
    bundleUrl: 'main.hbc',
    bundleSha256: SAMPLE_SHA256,
    bundleSize: 1024,
    assets: [
      {
        name: 'nitro_image_0123456789abcdef',
        url: 'assets/nitro_image_0123456789abcdef',
        sha256: 'd'.repeat(64),
        size: 512,
        kind: 'bitmap',
        format: 'png',
        scale: 3,
      },
    ],
    ...overrides,
  }
}

describe('manifest validation', () => {
  it('accepts a valid v1 update manifest', () => {
    const manifest = validateManifest(makeValidManifest())
    expect(manifest.schemaVersion).toBe(1)
    expect(manifest.id).toBe('update-2026-12-20-001')
    expect(manifest.frameworkId).toBe(SAMPLE_FRAMEWORK_ID)
    expect(manifest.assets).toHaveLength(1)
    expect(manifest.assets[0]?.scale).toBe(3)
  })

  it('accepts a valid rollBackToEmbedded directive without bundle fields', () => {
    const manifest = validateManifest({
      schemaVersion: 1,
      id: 'rollback-001',
      runtimeVersion: '1.0.0',
      channel: 'production',
      platform: 'android',
      createdAt: '2026-12-20T18:00:00.000Z',
      directive: 'rollBackToEmbedded',
      assets: [],
    })
    expect(manifest.directive).toBe('rollBackToEmbedded')
    expect(manifest.bundleUrl).toBeUndefined()
  })

  it('normalizes uppercase SHA-256 and frameworkId digests to lowercase', () => {
    const manifest = validateManifest(
      makeValidManifest({
        frameworkId: 'A'.repeat(64),
        bundleSha256: 'F'.repeat(64),
      }),
    )
    expect(manifest.frameworkId).toBe('a'.repeat(64))
    expect(manifest.bundleSha256).toBe('f'.repeat(64))
  })

  it('rejects unsupported schemaVersion', () => {
    expect(() => validateManifest(makeValidManifest({ schemaVersion: 2 }))).toThrow(ManifestValidationError)
  })

  it('rejects path traversal in update id and asset name', () => {
    expect(() => validateManifest(makeValidManifest({ id: '../evil' }))).toThrow(ManifestValidationError)
    expect(() => validateManifest(makeValidManifest({ id: 'foo/bar' }))).toThrow(ManifestValidationError)
    expect(() => validateManifest(makeValidManifest({ id: 'a..b' }))).toThrow(ManifestValidationError)
    expect(() =>
      validateManifest(
        makeValidManifest({
          assets: [{ name: '../passwd', url: 'assets/a', sha256: SAMPLE_SHA256, size: 10 }],
        }),
      ),
    ).toThrow(ManifestValidationError)
  })

  it('rejects invalid bundle hashes, missing bundleUrl, non-integer sizes, and duplicate assets', () => {
    expect(safeValidateManifest(makeValidManifest({ bundleSha256: 'not-a-hash' })).ok).toBe(false)
    expect(safeValidateManifest(makeValidManifest({ bundleUrl: '' })).ok).toBe(false)
    expect(safeValidateManifest(makeValidManifest({ bundleSize: 0 })).ok).toBe(false)
    expect(safeValidateManifest(makeValidManifest({ bundleSize: 12.5 })).ok).toBe(false)
    expect(safeValidateManifest(makeValidManifest({ platform: 'web' })).ok).toBe(false)
    expect(safeValidateManifest(makeValidManifest({ createdAt: 'not-a-date' })).ok).toBe(false)
    expect(
      safeValidateManifest(
        makeValidManifest({
          assets: [
            { name: 'dup_asset', url: 'assets/1', sha256: SAMPLE_SHA256, size: 10 },
            { name: 'dup_asset', url: 'assets/2', sha256: SAMPLE_SHA256, size: 10 },
          ],
        }),
      ).ok,
    ).toBe(false)
  })

  it('parses JSON strings cleanly and rejects malformed JSON', () => {
    const json = JSON.stringify(makeValidManifest())
    expect(parseManifestJson(json).id).toBe('update-2026-12-20-001')
    expect(() => parseManifestJson('{bad json')).toThrow(ManifestValidationError)
  })

  it('resolves relative and absolute manifest asset URLs safely', () => {
    expect(resolveManifestAssetUrl('main.hbc', 'https://cdn.example.com/prod/ios/manifest.json')).toBe(
      'https://cdn.example.com/prod/ios/main.hbc',
    )
    expect(resolveManifestAssetUrl('./assets/img.png', 'https://cdn.example.com/prod/ios/')).toBe(
      'https://cdn.example.com/prod/ios/assets/img.png',
    )
    expect(resolveManifestAssetUrl('https://assets.example.com/a.hbc')).toBe('https://assets.example.com/a.hbc')
    expect(() => resolveManifestAssetUrl('file:///etc/passwd')).toThrow(ManifestValidationError)
    expect(() => resolveManifestAssetUrl('main.hbc')).toThrow(ManifestValidationError)
  })
})

describe('manifest compatibility checks', () => {
  const manifest: UpdateManifest = validateManifest(makeValidManifest())

  it('accepts matching runtimeVersion, channel, platform, and frameworkId', () => {
    const result = checkManifestCompatibility(manifest, {
      runtimeVersion: '1.0.0',
      channel: 'production',
      platform: 'ios',
      frameworkId: SAMPLE_FRAMEWORK_ID,
    })
    expect(result).toEqual({ compatible: true })
  })

  it('rejects runtimeVersion mismatch', () => {
    const result = checkManifestCompatibility(manifest, {
      runtimeVersion: '2.0.0',
      channel: 'production',
      platform: 'ios',
      frameworkId: SAMPLE_FRAMEWORK_ID,
    })
    expect(result.compatible).toBe(false)
    if (!result.compatible) expect(result.reason).toBe('runtime_version_mismatch')
  })

  it('rejects frameworkId mismatch', () => {
    const result = checkManifestCompatibility(manifest, {
      runtimeVersion: '1.0.0',
      channel: 'production',
      platform: 'ios',
      frameworkId: OTHER_FRAMEWORK_ID,
    })
    expect(result.compatible).toBe(false)
    if (!result.compatible) expect(result.reason).toBe('framework_id_mismatch')
  })

  it('rejects channel, platform, blacklisted, and already-running updates', () => {
    const wrongChannel = checkManifestCompatibility(manifest, {
      runtimeVersion: '1.0.0',
      channel: 'staging',
    })
    expect(wrongChannel.compatible ? null : wrongChannel.reason).toBe('channel_mismatch')

    const wrongPlatform = checkManifestCompatibility(manifest, {
      runtimeVersion: '1.0.0',
      channel: 'production',
      platform: 'android',
    })
    expect(wrongPlatform.compatible ? null : wrongPlatform.reason).toBe('platform_mismatch')

    const blacklisted = checkManifestCompatibility(manifest, {
      runtimeVersion: '1.0.0',
      channel: 'production',
      blacklistedUpdateIds: [manifest.id],
    })
    expect(blacklisted.compatible ? null : blacklisted.reason).toBe('blacklisted')

    const alreadyRunning = checkManifestCompatibility(manifest, {
      runtimeVersion: '1.0.0',
      channel: 'production',
      activeUpdateId: manifest.id,
    })
    expect(alreadyRunning.compatible ? null : alreadyRunning.reason).toBe('already_running')
  })
})

describe('Ed25519 keygen, signing, and verification', () => {
  it('signs and verifies a manifest with raw 32-byte base64, SPKI DER base64, and PEM keys', () => {
    const pair = generateEd25519KeyPair()
    const payload = JSON.stringify(makeValidManifest())
    const signature = signBytesEd25519(payload, pair.privateKeyPem)

    // Raw 32-byte base64 key
    expect(Buffer.from(pair.publicKeyBase64, 'base64').length).toBe(32)
    expect(verifyEd25519Signature(payload, signature, pair.publicKeyBase64)).toBe(true)

    // PEM key
    expect(verifyEd25519Signature(payload, signature, pair.publicKeyPem)).toBe(true)

    // SPKI DER 44-byte base64 key
    const spkiBase64 = Buffer.concat([ED25519_SPKI_PREFIX, Buffer.from(pair.publicKeyBase64, 'base64')]).toString('base64')
    expect(verifyEd25519Signature(payload, signature, spkiBase64)).toBe(true)
    expect(extractRawEd25519PublicKeyBase64(spkiBase64)).toBe(pair.publicKeyBase64)
    expect(extractRawEd25519PublicKeyBase64(pair.publicKeyPem)).toBe(pair.publicKeyBase64)

    // Signing with raw 32-byte base64 private seed produces the same valid signature
    const sigFromRawSeed = signBytesEd25519(payload, pair.privateKeyBase64)
    expect(sigFromRawSeed).toBe(signature)
  })

  it('rejects tampered manifests, wrong keys, and malformed signatures', () => {
    const pairA = generateEd25519KeyPair()
    const pairB = generateEd25519KeyPair()
    const payload = JSON.stringify(makeValidManifest())
    const signature = signBytesEd25519(payload, pairA.privateKeyPem)

    // Tampered payload
    const tampered = payload.replace('1.0.0', '1.0.1')
    expect(verifyEd25519Signature(tampered, signature, pairA.publicKeyBase64)).toBe(false)

    // Wrong public key
    expect(verifyEd25519Signature(payload, signature, pairB.publicKeyBase64)).toBe(false)

    // Corrupted signature bytes
    const sigBuf = Buffer.from(signature, 'base64')
    sigBuf[0] = sigBuf[0]! ^ 0xff
    expect(verifyEd25519Signature(payload, sigBuf.toString('base64'), pairA.publicKeyBase64)).toBe(false)

    // Wrong signature length
    expect(verifyEd25519Signature(payload, Buffer.alloc(32).toString('base64'), pairA.publicKeyBase64)).toBe(false)
    expect(verifyEd25519Signature(payload, 'not-valid-base64!!!', pairA.publicKeyBase64)).toBe(false)
  })
})

describe('SHA-256 verification', () => {
  const tempDirs: string[] = []

  afterEach(async () => {
    for (const dir of tempDirs.splice(0)) {
      await rm(dir, { recursive: true, force: true })
    }
  })

  it('computes and verifies SHA-256 hashes and sizes for buffers and files', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'nitro-updates-sha-'))
    tempDirs.push(dir)
    const filePath = join(dir, 'main.hbc')
    const bytes = new Uint8Array([0xc6, 0x1f, 0xbc, 0x03, 0xc1, 0x03, 0x19, 0x1f, 1, 2, 3, 4])
    await writeFile(filePath, bytes)

    const expectedHex = sha256Hex(bytes)
    const streamed = await sha256FileHex(filePath)
    expect(streamed.sha256).toBe(expectedHex)
    expect(streamed.size).toBe(bytes.length)

    const okCheck = await verifyFileSha256(filePath, expectedHex, bytes.length)
    expect(okCheck.ok).toBe(true)

    const badHash = await verifyFileSha256(filePath, '0'.repeat(64), bytes.length)
    expect(badHash.ok).toBe(false)
    expect(badHash.reason).toContain('SHA-256 mismatch')

    const badSize = await verifyFileSha256(filePath, expectedHex, bytes.length + 1)
    expect(badSize.ok).toBe(false)
    expect(badSize.reason).toContain('Size mismatch')
  })
})
