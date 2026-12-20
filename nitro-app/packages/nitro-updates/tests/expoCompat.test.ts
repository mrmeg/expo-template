import { afterEach, beforeEach, describe, expect, it, mock } from 'bun:test'
import nitroUpdatesBundlerPlugin, { transformOtaAssetModule } from '../src/bundlerPlugin'
import type { LaunchInfo, StageResult, UpdateCheckResult } from '../src/specs/Updates.nitro'

// Stub the Nitrogen-generated hybrid class module so unit tests run before `nitro-ui prepare`
// generates `nitrogen/generated/shared/javascript/Updates.cjs`.
mock.module('../src/specs/Updates.nitro', () => ({
  Updates: new Proxy(
    {},
    {
      get(_target, prop) {
        throw new Error(`Unexpected unmocked native Updates.${String(prop)} call in unit test`)
      },
    },
  ),
}))

const ExpoUpdates = await import('../src/expoCompat')
const expoCompat = ExpoUpdates.default
const {
  checkForUpdateAsync,
  configureUpdates,
  confirmUpdateReady,
  decodeBase64ToArrayBuffer,
  fetchUpdateAsync,
  getLaunchInfo,
  getUpdateDirectory,
  getUpdatesStateSnapshot,
  hasOtaAsset,
  readOtaAsset,
  registerOtaFonts,
  reloadAsync,
  resetNativeUpdatesModule,
  rollbackToEmbedded,
  setNativeUpdatesModule,
} = await import('../src/index')
import type { NativeUpdatesBridge } from '../src/index'

const FRAMEWORK_A = 'a'.repeat(64)
const FRAMEWORK_B = 'b'.repeat(64)
const BUNDLE_SHA = '1'.repeat(64)
const ASSET_SHA = '2'.repeat(64)

function createMockBridge(initialLaunch?: Partial<LaunchInfo>) {
  const calls: string[] = []
  let configured: { publicKey?: string; runtimeVersion: string; channel: string } | null = null
  let launchInfo: LaunchInfo = {
    updateId: undefined,
    isEmbeddedLaunch: true,
    runtimeVersion: '1.0.0',
    frameworkId: FRAMEWORK_A,
    channel: 'production',
    createdAt: undefined,
    isEmergencyLaunch: false,
    rollbackCount: 0,
    manifestJson: undefined,
    ...initialLaunch,
  }
  const assets = new Map<string, string>()
  let updateDirectory: string | undefined = undefined
  let nextCheckResult: UpdateCheckResult = {
    isAvailable: false,
    manifestJson: undefined,
    signature: undefined,
    reason: 'No update available.',
  }
  let nextStageResult: StageResult = {
    staged: true,
    updateId: 'u-next',
    isRollBackToEmbedded: false,
    manifestJson: undefined,
    error: undefined,
  }
  let lastCheckHeaders = ''
  let lastStageHeaders = ''

  const bridge: NativeUpdatesBridge = {
    configure(publicKeyBase64, runtimeVersion, channel) {
      calls.push(`configure:${runtimeVersion}:${channel}`)
      configured = { publicKey: publicKeyBase64, runtimeVersion, channel }
      launchInfo = { ...launchInfo, runtimeVersion, channel }
    },
    getLaunchInfo() {
      return { ...launchInfo }
    },
    async checkForUpdate(manifestUrl, headersJson) {
      calls.push(`checkForUpdate:${manifestUrl}`)
      lastCheckHeaders = headersJson
      return nextCheckResult
    },
    async downloadAndStageUpdate(_manifestJson, _signature, headersJson) {
      calls.push('downloadAndStageUpdate')
      lastStageHeaders = headersJson
      return nextStageResult
    },
    confirmReady() {
      calls.push('confirmReady')
    },
    reload() {
      calls.push('reload')
    },
    rollbackToEmbedded() {
      calls.push('rollbackToEmbedded')
      launchInfo = {
        ...launchInfo,
        updateId: undefined,
        isEmbeddedLaunch: true,
        createdAt: undefined,
        manifestJson: undefined,
      }
      updateDirectory = undefined
    },
    hasAsset(name) {
      return assets.has(name)
    },
    async readAssetBase64(name) {
      return assets.get(name)
    },
    getUpdateDirectory() {
      return updateDirectory
    },
  }

  return {
    bridge,
    calls,
    assets,
    getConfigured: () => configured,
    getLastCheckHeaders: () => lastCheckHeaders,
    getLastStageHeaders: () => lastStageHeaders,
    setLaunchInfo: (next: Partial<LaunchInfo>) => {
      launchInfo = { ...launchInfo, ...next }
    },
    setUpdateDirectory: (dir: string | undefined) => {
      updateDirectory = dir
    },
    setNextCheckResult: (res: UpdateCheckResult) => {
      nextCheckResult = res
    },
    setNextStageResult: (res: StageResult) => {
      nextStageResult = res
    },
  }
}

describe('core JS API and expo-updates compatibility adapter', () => {
  const globalWithFramework = globalThis as { __nitroUIFramework?: { id?: string } }

  beforeEach(() => {
    delete globalWithFramework.__nitroUIFramework
    resetNativeUpdatesModule()
  })

  afterEach(() => {
    delete globalWithFramework.__nitroUIFramework
    resetNativeUpdatesModule()
  })

  it('syncs expoCompat properties and runs check -> fetch -> reload flow', async () => {
    const manifestObj = {
      schemaVersion: 1 as const,
      id: 'update-42',
      runtimeVersion: '1.0.0',
      frameworkId: FRAMEWORK_A,
      channel: 'production',
      platform: 'ios' as const,
      createdAt: '2026-12-20T19:00:00.000Z',
      directive: 'update' as const,
      bundleUrl: 'main.hbc',
      bundleSha256: BUNDLE_SHA,
      bundleSize: 2048,
      assets: [],
    }
    const manifestJson = JSON.stringify(manifestObj)

    const mock = createMockBridge({
      updateId: 'update-41',
      isEmbeddedLaunch: false,
      createdAt: '2026-12-19T10:00:00.000Z',
      isEmergencyLaunch: false,
      rollbackCount: 0,
      manifestJson: JSON.stringify({ ...manifestObj, id: 'update-41', createdAt: '2026-12-19T10:00:00.000Z' }),
    })
    mock.setNextCheckResult({
      isAvailable: true,
      manifestJson,
      signature: 'fake-sig',
      reason: undefined,
    })
    mock.setNextStageResult({
      staged: true,
      updateId: 'update-42',
      isRollBackToEmbedded: false,
      manifestJson,
      error: undefined,
    })

    globalWithFramework.__nitroUIFramework = { id: FRAMEWORK_A }
    setNativeUpdatesModule(mock.bridge)
    configureUpdates({
      manifestUrl: 'https://updates.example.com/production/ios/manifest.json',
      runtimeVersion: '1.0.0',
      channel: 'production',
      publicKeyBase64: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
    })

    // Check live expoCompat named bindings AND default export getters
    expect(ExpoUpdates.updateId).toBe('update-41')
    expect(expoCompat.updateId).toBe('update-41')
    expect(ExpoUpdates.isEmbeddedLaunch).toBe(false)
    expect(ExpoUpdates.isEmergencyLaunch).toBe(false)
    expect(ExpoUpdates.isEnabled).toBe(true)
    expect(ExpoUpdates.runtimeVersion).toBe('1.0.0')
    expect(ExpoUpdates.channel).toBe('production')
    expect(ExpoUpdates.createdAt?.toISOString()).toBe('2026-12-19T10:00:00.000Z')
    expect(ExpoUpdates.manifest.id).toBe('update-41')

    // checkForUpdateAsync
    const check = await ExpoUpdates.checkForUpdateAsync()
    expect(check.isAvailable).toBe(true)
    expect(check.isRollBackToEmbedded).toBe(false)
    if (check.isAvailable) {
      expect(check.manifest.id).toBe('update-42')
    }
    const sentCheckHeaders = JSON.parse(mock.getLastCheckHeaders()) as Record<string, string>
    expect(sentCheckHeaders['X-Nitro-Framework-Id']).toBe(FRAMEWORK_A)

    // fetchUpdateAsync reuses checked manifest and passes manifest URL header for relative URLs
    const fetched = await ExpoUpdates.fetchUpdateAsync()
    expect(fetched.isNew).toBe(true)
    expect(fetched.isRollBackToEmbedded).toBe(false)
    expect(fetched.manifest?.id).toBe('update-42')
    const sentStageHeaders = JSON.parse(mock.getLastStageHeaders()) as Record<string, string>
    expect(sentStageHeaders['X-Nitro-Manifest-Url']).toBe('https://updates.example.com/production/ios/manifest.json')

    // confirm & reload
    confirmUpdateReady()
    await ExpoUpdates.reloadAsync()
    expect(mock.calls).toContain('confirmReady')
    expect(mock.calls).toContain('reload')

    // rollbackToEmbedded updates expoCompat bindings live
    rollbackToEmbedded()
    expect(ExpoUpdates.updateId).toBeNull()
    expect(ExpoUpdates.isEmbeddedLaunch).toBe(true)
  })

  it('rejects frameworkId mismatch on JS side before staging', async () => {
    const mismatchedManifest = JSON.stringify({
      schemaVersion: 1,
      id: 'update-bad-fw',
      runtimeVersion: '1.0.0',
      frameworkId: FRAMEWORK_B,
      channel: 'production',
      platform: 'ios',
      createdAt: '2026-12-20T19:00:00.000Z',
      directive: 'update',
      bundleUrl: 'main.hbc',
      bundleSha256: BUNDLE_SHA,
      bundleSize: 1024,
      assets: [],
    })

    const mock = createMockBridge({ frameworkId: FRAMEWORK_A })
    mock.setNextCheckResult({
      isAvailable: true,
      manifestJson: mismatchedManifest,
      signature: undefined,
      reason: undefined,
    })

    globalWithFramework.__nitroUIFramework = { id: FRAMEWORK_A }
    setNativeUpdatesModule(mock.bridge)
    configureUpdates({
      manifestUrl: 'https://updates.example.com/manifest.json',
      runtimeVersion: '1.0.0',
    })

    const check = await checkForUpdateAsync()
    expect(check.isAvailable).toBe(false)
    expect(check.reason).toContain('frameworkId mismatch')

    await expect(fetchUpdateAsync({ manifestJson: mismatchedManifest })).rejects.toThrow('frameworkId mismatch')
  })

  it('supports rollBackToEmbedded directive through expoCompat', async () => {
    const rollbackManifest = JSON.stringify({
      schemaVersion: 1,
      id: 'rollback-2026-12-20',
      runtimeVersion: '1.0.0',
      channel: 'production',
      platform: 'ios',
      createdAt: '2026-12-20T20:00:00.000Z',
      directive: 'rollBackToEmbedded',
      assets: [],
    })

    const mock = createMockBridge({
      updateId: 'update-41',
      isEmbeddedLaunch: false,
    })
    mock.setNextCheckResult({
      isAvailable: true,
      manifestJson: rollbackManifest,
      signature: undefined,
      reason: undefined,
    })
    mock.setNextStageResult({
      staged: true,
      updateId: 'rollback-2026-12-20',
      isRollBackToEmbedded: true,
      manifestJson: rollbackManifest,
      error: undefined,
    })

    setNativeUpdatesModule(mock.bridge)
    configureUpdates({
      manifestUrl: 'https://updates.example.com/manifest.json',
      runtimeVersion: '1.0.0',
    })

    const check = await ExpoUpdates.checkForUpdateAsync()
    expect(check.isAvailable).toBe(false)
    expect(check.isRollBackToEmbedded).toBe(true)

    const fetched = await ExpoUpdates.fetchUpdateAsync()
    expect(fetched.isNew).toBe(false)
    expect(fetched.isRollBackToEmbedded).toBe(true)
  })

  it('decodes OTA assets from base64 and registers staged OTA fonts', async () => {
    const payload = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0xff])
    const base64 = Buffer.from(payload).toString('base64')

    const mock = createMockBridge({
      updateId: 'update-assets',
      isEmbeddedLaunch: false,
      manifestJson: JSON.stringify({
        schemaVersion: 1,
        id: 'update-assets',
        runtimeVersion: '1.0.0',
        channel: 'production',
        platform: 'ios',
        createdAt: '2026-12-20T20:00:00.000Z',
        directive: 'update',
        bundleUrl: 'main.hbc',
        bundleSha256: BUNDLE_SHA,
        bundleSize: 512,
        assets: [
          {
            name: 'nitro_font_abc',
            url: 'assets/nitro_font_abc',
            sha256: ASSET_SHA,
            size: payload.length,
            kind: 'font',
            format: 'ttf',
          },
        ],
      }),
    })
    mock.assets.set('nitro_image_hero', base64)
    mock.assets.set('nitro_font_abc', base64)
    mock.setUpdateDirectory('/tmp/updates/update-assets')

    setNativeUpdatesModule(mock.bridge)

    expect(getLaunchInfo().updateId).toBe('update-assets')
    expect(getUpdateDirectory()).toBe('/tmp/updates/update-assets')
    expect(hasOtaAsset('nitro_image_hero')).toBe(true)
    expect(hasOtaAsset('nitro_image_missing')).toBe(false)

    const decoded = await readOtaAsset('nitro_image_hero')
    expect(decoded).toBeDefined()
    expect(Array.from(new Uint8Array(decoded!))).toEqual(Array.from(payload))
    expect(await readOtaAsset('nitro_image_missing')).toBeUndefined()

    const registered: { name: string; length: number }[] = []
    const names = await registerOtaFonts((name, data) => {
      registered.push({ name, length: data.byteLength })
    })
    expect(names).toEqual(['nitro_font_abc'])
    expect(registered).toEqual([{ name: 'nitro_font_abc', length: payload.length }])

    // Direct decoder check for empty & padded strings
    expect(new Uint8Array(decodeBase64ToArrayBuffer('')).length).toBe(0)
    expect(Buffer.from(decodeBase64ToArrayBuffer(Buffer.from('hello').toString('base64'))).toString('utf8')).toBe('hello')
  })
})

describe('bundlerPlugin OTA asset transforms', () => {
  it('wraps production image modules to check ImageFactory.hasResource then readOtaAsset', () => {
    const transformed = transformOtaAssetModule(
      `import { ImageLoader } from 'nitro-ui-renderer/hybrids'\nimport assetName from 'nitro:asset-name'\nconst load = async () => ({ resourceName: assetName })\nexport default new ImageLoader(load)`,
      '\0nitro-asset:nitro_image_deadbeef',
    )
    expect(transformed).not.toBeNull()
    expect(transformed?.kind).toBe('image')
    expect(transformed?.code).toContain('ImageFactory.hasResource(assetName)')
    expect(transformed?.code).toContain('readOtaAsset(assetName)')
    expect(transformed?.code).toContain('from "nitro-updates"')
  })

  it('wraps production font modules to register OTA fonts via Fonts.registerFont', () => {
    const transformed = transformOtaAssetModule(
      `export default "nitro_font_1234";`,
      '\0nitro-asset:nitro_font_1234',
    )
    expect(transformed).not.toBeNull()
    expect(transformed?.kind).toBe('font')
    expect(transformed?.code).toContain('hasOtaAsset(fontName)')
    expect(transformed?.code).toContain('Fonts.registerFont(fontName, data)')
  })

  it('is a no-op in development builds and ignores non-asset modules', () => {
    expect(
      nitroUpdatesBundlerPlugin({ root: '/app', platform: 'ios', mode: 'development' }),
    ).toEqual([])
    expect(
      transformOtaAssetModule('export const x = 1', '/app/src/index.ts'),
    ).toBeNull()
  })
})
