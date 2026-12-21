import { afterEach, describe, expect, it } from 'bun:test'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { main, nativeBundleDir, resolveHermes, runKeygen, runSign, runVerify } from '../src/cli'
import { sha256Hex, type UpdateManifest } from '../src/manifest'

describe('nitro-updates CLI (keygen, sign, verify)', () => {
  const tempDirs: string[] = []

  afterEach(async () => {
    for (const dir of tempDirs.splice(0)) {
      await rm(dir, { recursive: true, force: true })
    }
  })

  async function createSyntheticUpdateDir(frameworkId?: string) {
    const dir = await mkdtemp(join(tmpdir(), 'nitro-updates-cli-'))
    tempDirs.push(dir)
    const updateDir = join(dir, 'update')
    const assetsDir = join(updateDir, 'assets')
    await mkdir(assetsDir, { recursive: true })

    const bundleBytes = Buffer.from('HBC-MOCK-BYTECODE-V1-PAYLOAD')
    const imageBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3])
    const fontBytes = Buffer.from([0x00, 0x01, 0x00, 0x00, 0x00, 0x0a])

    await writeFile(join(updateDir, 'main.hbc'), bundleBytes)
    await writeFile(join(assetsDir, 'nitro_image_logo'), imageBytes)
    await writeFile(join(assetsDir, 'nitro_font_inter'), fontBytes)

    const manifest: UpdateManifest = {
      schemaVersion: 1,
      id: 'release-2026-12-20-1',
      runtimeVersion: '1.2.0',
      ...(frameworkId !== undefined ? { frameworkId } : {}),
      channel: 'production',
      platform: 'ios',
      createdAt: '2026-12-20T18:30:00.000Z',
      directive: 'update',
      bundleUrl: 'main.hbc',
      bundleSha256: sha256Hex(bundleBytes),
      bundleSize: bundleBytes.length,
      assets: [
        {
          name: 'nitro_image_logo',
          url: 'assets/nitro_image_logo',
          sha256: sha256Hex(imageBytes),
          size: imageBytes.length,
          kind: 'bitmap',
          format: 'png',
          scale: 3,
        },
        {
          name: 'nitro_font_inter',
          url: 'assets/nitro_font_inter',
          sha256: sha256Hex(fontBytes),
          size: fontBytes.length,
          kind: 'font',
          format: 'ttf',
        },
      ],
    }

    const manifestPath = join(updateDir, 'manifest.json')
    await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8')
    return { dir, updateDir, manifestPath, manifest }
  }

  it('generates Ed25519 keys on disk, signs manifest.json, and verifies the complete directory', async () => {
    const frameworkId = 'e'.repeat(64)
    const { dir, updateDir, manifestPath } = await createSyntheticUpdateDir(frameworkId)
    const keysDir = join(dir, 'keys')

    const keygen = await runKeygen({ outDir: keysDir })
    expect(existsSync(join(keysDir, 'private.pem'))).toBe(true)
    expect(existsSync(join(keysDir, 'public.pem'))).toBe(true)
    expect(existsSync(join(keysDir, 'public.base64'))).toBe(true)
    const privMode = (await stat(join(keysDir, 'private.pem'))).mode & 0o777
    expect(privMode).toBe(0o600)

    const signed = await runSign({
      manifestPath,
      privateKey: join(keysDir, 'private.pem'),
    })
    expect(existsSync(signed.signaturePath)).toBe(true)
    expect(Buffer.from(signed.signature, 'base64').length).toBe(64)

    const verified = await runVerify({
      dir: updateDir,
      publicKey: join(keysDir, 'public.base64'),
      runtimeVersion: '1.2.0',
      channel: 'production',
      frameworkId,
    })
    expect(verified.ok).toBe(true)
    expect(verified.signatureVerified).toBe(true)
    expect(verified.checkedAssets).toBe(2)

    // Verify also accepts raw base64 public key string directly
    const verifiedInline = await runVerify({
      dir: updateDir,
      publicKey: keygen.publicKeyBase64,
    })
    expect(verifiedInline.ok).toBe(true)
  })

  it('fails verify when manifest, bundle, asset, runtimeVersion, or frameworkId is tampered/mismatched', async () => {
    const frameworkId = 'a'.repeat(64)
    const { dir, updateDir, manifestPath } = await createSyntheticUpdateDir(frameworkId)
    const keysDir = join(dir, 'keys')
    await runKeygen({ outDir: keysDir })
    await runSign({ manifestPath, privateKey: join(keysDir, 'private.pem') })

    // Mismatched runtimeVersion
    await expect(
      runVerify({
        dir: updateDir,
        publicKey: join(keysDir, 'public.base64'),
        runtimeVersion: '9.9.9',
      }),
    ).rejects.toThrow('runtimeVersion mismatch')

    // Mismatched frameworkId
    await expect(
      runVerify({
        dir: updateDir,
        publicKey: join(keysDir, 'public.base64'),
        frameworkId: 'f'.repeat(64),
      }),
    ).rejects.toThrow('frameworkId mismatch')

    // Wrong public key
    const otherKeys = await runKeygen()
    await expect(
      runVerify({
        dir: updateDir,
        publicKey: otherKeys.publicKeyBase64,
      }),
    ).rejects.toThrow('Ed25519 signature verification failed')

    // Tampered asset bytes
    const assetPath = join(updateDir, 'assets', 'nitro_image_logo')
    const originalAsset = await readFile(assetPath)
    await writeFile(assetPath, Buffer.concat([originalAsset, Buffer.from([0x00])]))
    await expect(
      runVerify({
        dir: updateDir,
        publicKey: join(keysDir, 'public.base64'),
      }),
    ).rejects.toThrow('Asset verification failed')
    await writeFile(assetPath, originalAsset)

    // Tampered main.hbc bytes
    const bundlePath = join(updateDir, 'main.hbc')
    const originalBundle = await readFile(bundlePath)
    await writeFile(bundlePath, Buffer.from('CORRUPTED-BYTECODE'))
    await expect(
      runVerify({
        dir: updateDir,
        publicKey: join(keysDir, 'public.base64'),
      }),
    ).rejects.toThrow('Bundle verification failed')
    await writeFile(bundlePath, originalBundle)

    // Tampered manifest.json invalidates signature
    const rawManifest = await readFile(manifestPath, 'utf8')
    await writeFile(manifestPath, rawManifest.replace('1.2.0', '1.2.1'), 'utf8')
    await expect(
      runVerify({
        dir: updateDir,
        publicKey: join(keysDir, 'public.base64'),
      }),
    ).rejects.toThrow('Ed25519 signature verification failed')
  })

  it('executes keygen, sign, and verify end-to-end through CLI main()', async () => {
    const { dir, updateDir, manifestPath } = await createSyntheticUpdateDir()
    const keysDir = join(dir, 'cli-keys')

    expect(await main(['keygen', '--out-dir', keysDir])).toBe(0)
    expect(await main(['sign', '--manifest', manifestPath, '--private-key', join(keysDir, 'private.pem')])).toBe(0)
    expect(await main(['verify', '--dir', updateDir, '--public-key', join(keysDir, 'public.base64')])).toBe(0)
  })
})

describe('resolveHermes', () => {
  const tempDirs: string[] = []

  afterEach(async () => {
    for (const dir of tempDirs.splice(0)) {
      await rm(dir, { recursive: true, force: true })
    }
  })

  async function writePackage(dir: string, name: string) {
    await mkdir(dir, { recursive: true })
    await writeFile(join(dir, 'package.json'), JSON.stringify({ name, version: '0.0.0', main: 'index.js' }))
    await writeFile(join(dir, 'index.js'), 'module.exports = {}\n')
  }

  async function layout(appHasHermes: boolean) {
    const root = await mkdtemp(join(tmpdir(), 'nitro-updates-hermes-'))
    tempDirs.push(root)
    const app = join(root, 'app')
    const bundler = join(root, 'store', 'nitro-ui-bundler')
    await writePackage(app, 'app')
    await writePackage(bundler, 'nitro-ui-bundler')
    await writePackage(join(bundler, 'node_modules', 'nitro-hermes'), 'nitro-hermes')
    if (appHasHermes) await writePackage(join(app, 'node_modules', 'nitro-hermes'), 'nitro-hermes')
    return { app, bundlerPkg: join(bundler, 'package.json') }
  }

  it("uses the bundler's nitro-hermes when the app does not list one", async () => {
    const { app, bundlerPkg } = await layout(false)
    const resolved = resolveHermes(createRequire(join(app, 'package.json')), bundlerPkg)
    expect(resolved).toContain(join('store', 'nitro-ui-bundler', 'node_modules', 'nitro-hermes'))
  })

  it("prefers the app's own nitro-hermes", async () => {
    const { app, bundlerPkg } = await layout(true)
    const resolved = resolveHermes(createRequire(join(app, 'package.json')), bundlerPkg)
    expect(resolved).toContain(join('app', 'node_modules', 'nitro-hermes'))
  })
})

describe('nativeBundleDir', () => {
  const tempDirs: string[] = []

  afterEach(async () => {
    for (const dir of tempDirs.splice(0)) {
      await rm(dir, { recursive: true, force: true })
    }
  })

  it("bundles iOS updates from the Xcode project's folder and Android ones from the app root", async () => {
    const app = await mkdtemp(join(tmpdir(), 'nitro-updates-native-dir-'))
    tempDirs.push(app)
    await mkdir(join(app, 'ios'))
    expect(nativeBundleDir(app, 'ios')).toBe(join(app, 'ios'))
    expect(nativeBundleDir(app, 'android')).toBe(app)
  })

  it('falls back to the app root when the app has no ios folder', async () => {
    const app = await mkdtemp(join(tmpdir(), 'nitro-updates-native-dir-'))
    tempDirs.push(app)
    expect(nativeBundleDir(app, 'ios')).toBe(app)
  })
})
