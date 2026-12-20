import { useSyncExternalStore } from 'react'
import {
  checkManifestCompatibility,
  safeValidateManifest,
  type CompatibilityCheckResult,
  type UpdateAssetManifest,
  type UpdateDirective,
  type UpdateManifest,
  type UpdatePlatform,
  type WatchdogLaunchDecision,
  type WatchdogState,
} from './manifestCore'
import {
  Updates,
  type LaunchInfo,
  type StageResult,
  type UpdateCheckResult,
} from './specs/Updates.nitro'

export {
  Updates,
  type LaunchInfo,
  type StageResult,
  type UpdateCheckResult,
}
export type {
  CompatibilityCheckResult,
  UpdateAssetManifest,
  UpdateDirective,
  UpdateManifest,
  UpdatePlatform,
  WatchdogLaunchDecision,
  WatchdogState,
}

/** Interface matching the static methods on the native `Updates` HybridObject (used for testing). */
export interface NativeUpdatesBridge {
  configure(publicKeyBase64: string | undefined, runtimeVersion: string, channel: string): void
  getLaunchInfo(): LaunchInfo
  checkForUpdate(manifestUrl: string, headersJson: string): Promise<UpdateCheckResult>
  downloadAndStageUpdate(manifestJson: string, signature: string | undefined, headersJson: string): Promise<StageResult>
  confirmReady(): void
  reload(): void
  rollbackToEmbedded(): void
  hasAsset(name: string): boolean
  readAssetBase64(name: string): Promise<string | undefined>
  getUpdateDirectory(): string | undefined
}

export interface UpdatesConfig {
  /** Remote URL returning the update manifest JSON (e.g. `https://updates.example.com/production/ios/manifest.json`). */
  manifestUrl: string
  /** Binary runtime version string used to ensure native compatibility. */
  runtimeVersion: string
  /** Release channel (defaults to `"production"`). */
  channel?: string
  /** Optional base64-encoded Ed25519 public key (raw 32-byte or SPKI DER) for signature verification. */
  publicKeyBase64?: string
  /** Optional extra HTTP headers sent on manifest and asset requests. */
  headers?: Record<string, string>
  /** When true, immediately calls `confirmUpdateReady()` during `configureUpdates()`. Defaults to `false`. */
  autoConfirmReady?: boolean
}

export interface ParsedLaunchInfo extends LaunchInfo {
  /** Parsed manifest when running an OTA update, or undefined when running embedded. */
  manifest: UpdateManifest | undefined
}

export interface CheckUpdateOptions {
  manifestUrl?: string
  headers?: Record<string, string>
}

export interface CheckUpdateResponse {
  isAvailable: boolean
  isRollBackToEmbedded: boolean
  manifest: UpdateManifest | undefined
  manifestJson: string | undefined
  signature: string | undefined
  reason: string | undefined
}

export interface FetchUpdateOptions {
  manifestJson?: string
  signature?: string
  headers?: Record<string, string>
}

export interface FetchUpdateResponse {
  isNew: boolean
  isRollBackToEmbedded: boolean
  updateId: string | undefined
  manifest: UpdateManifest | undefined
}

export interface UpdatesState {
  currentlyRunning: ParsedLaunchInfo
  isChecking: boolean
  isDownloading: boolean
  isUpdateAvailable: boolean
  isUpdatePending: boolean
  availableUpdate: UpdateManifest | undefined
  downloadedUpdate: UpdateManifest | undefined
  checkError: Error | undefined
  downloadError: Error | undefined
  lastCheckForUpdateTimeSinceRestart: Date | undefined
}

interface PendingCheckedUpdate {
  manifestUrl: string
  manifestJson: string
  signature: string | undefined
  manifest: UpdateManifest
}

let customBridge: NativeUpdatesBridge | null = null
let activeConfig: Required<Pick<UpdatesConfig, 'manifestUrl' | 'runtimeVersion' | 'channel'>> & {
  publicKeyBase64: string | undefined
  headers: Record<string, string>
} | null = null
let pendingCheckedUpdate: PendingCheckedUpdate | null = null

const EMPTY_LAUNCH_INFO: ParsedLaunchInfo = {
  updateId: undefined,
  isEmbeddedLaunch: true,
  runtimeVersion: '',
  frameworkId: undefined,
  channel: 'production',
  createdAt: undefined,
  isEmergencyLaunch: false,
  rollbackCount: 0,
  manifestJson: undefined,
  manifest: undefined,
}

let currentState: UpdatesState = {
  currentlyRunning: EMPTY_LAUNCH_INFO,
  isChecking: false,
  isDownloading: false,
  isUpdateAvailable: false,
  isUpdatePending: false,
  availableUpdate: undefined,
  downloadedUpdate: undefined,
  checkError: undefined,
  downloadError: undefined,
  lastCheckForUpdateTimeSinceRestart: undefined,
}

const listeners = new Set<() => void>()

function emitChange(): void {
  for (const listener of listeners) listener()
}

function updateState(patch: Partial<UpdatesState>): void {
  currentState = { ...currentState, ...patch }
  emitChange()
}

function getBridge(): NativeUpdatesBridge {
  return customBridge ?? Updates
}

/** Reads the Static Hermes framework fingerprint installed in Release builds (`globalThis.__nitroUIFramework?.id`). */
export function getRuntimeFrameworkId(): string | undefined {
  const g = globalThis as { __nitroUIFramework?: { id?: unknown } }
  const id = g.__nitroUIFramework?.id
  return typeof id === 'string' && id.length > 0 ? id : undefined
}

/** Injects a mock native bridge for unit tests. Pass `null` to restore the real Nitro HybridObject. */
export function setNativeUpdatesModule(bridge: NativeUpdatesBridge | null): void {
  customBridge = bridge
  pendingCheckedUpdate = null
  currentState = {
    currentlyRunning: safeReadLaunchInfo(),
    isChecking: false,
    isDownloading: false,
    isUpdateAvailable: false,
    isUpdatePending: false,
    availableUpdate: undefined,
    downloadedUpdate: undefined,
    checkError: undefined,
    downloadError: undefined,
    lastCheckForUpdateTimeSinceRestart: undefined,
  }
  emitChange()
}

/** Resets configuration, cached state, and any mock native bridge (primarily for tests). */
export function resetNativeUpdatesModule(): void {
  activeConfig = null
  setNativeUpdatesModule(null)
}

/** Returns whether `configureUpdates()` has been called in this session. */
export function isUpdatesConfigured(): boolean {
  return activeConfig !== null
}

/** Subscribes to `UpdatesState` changes (used internally by `useUpdates` and `expoCompat`). */
export function subscribeUpdatesState(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function getUpdatesStateSnapshot(): UpdatesState {
  return currentState
}

function parseLaunchInfo(raw: LaunchInfo): ParsedLaunchInfo {
  let manifest: UpdateManifest | undefined
  if (raw.manifestJson !== undefined && raw.manifestJson.length > 0) {
    try {
      const parsed = safeValidateManifest(JSON.parse(raw.manifestJson))
      if (parsed.ok) manifest = parsed.manifest
    } catch {
      manifest = undefined
    }
  }
  const frameworkId = raw.frameworkId ?? manifest?.frameworkId ?? getRuntimeFrameworkId()
  return {
    ...raw,
    frameworkId,
    manifest,
  }
}

function safeReadLaunchInfo(): ParsedLaunchInfo {
  try {
    return parseLaunchInfo(getBridge().getLaunchInfo())
  } catch {
    return {
      ...EMPTY_LAUNCH_INFO,
      runtimeVersion: activeConfig?.runtimeVersion ?? '',
      channel: activeConfig?.channel ?? 'production',
      frameworkId: getRuntimeFrameworkId(),
    }
  }
}

/** Configures OTA signature verification, runtime version, channel, and manifest URL. */
export function configureUpdates(config: UpdatesConfig): void {
  const channel = config.channel ?? 'production'
  activeConfig = {
    manifestUrl: config.manifestUrl,
    runtimeVersion: config.runtimeVersion,
    channel,
    publicKeyBase64: config.publicKeyBase64,
    headers: { ...(config.headers ?? {}) },
  }
  getBridge().configure(config.publicKeyBase64, config.runtimeVersion, channel)
  if (config.autoConfirmReady === true) {
    getBridge().confirmReady()
  }
  updateState({ currentlyRunning: safeReadLaunchInfo() })
}

/** Returns parsed launch information for the currently running bundle. */
export function getLaunchInfo(): ParsedLaunchInfo {
  const info = parseLaunchInfo(getBridge().getLaunchInfo())
  if (info.updateId !== currentState.currentlyRunning.updateId ||
      info.isEmbeddedLaunch !== currentState.currentlyRunning.isEmbeddedLaunch ||
      info.rollbackCount !== currentState.currentlyRunning.rollbackCount ||
      info.isEmergencyLaunch !== currentState.currentlyRunning.isEmergencyLaunch) {
    currentState = { ...currentState, currentlyRunning: info }
  }
  return info
}

function buildRequestHeaders(extraHeaders?: Record<string, string>, manifestUrl?: string): Record<string, string> {
  const headers: Record<string, string> = {
    ...(activeConfig?.headers ?? {}),
    ...(extraHeaders ?? {}),
  }
  const frameworkId = getRuntimeFrameworkId()
  if (frameworkId !== undefined && headers['X-Nitro-Framework-Id'] === undefined) {
    headers['X-Nitro-Framework-Id'] = frameworkId
  }
  if (activeConfig !== null) {
    if (headers['X-Nitro-Runtime-Version'] === undefined) {
      headers['X-Nitro-Runtime-Version'] = activeConfig.runtimeVersion
    }
    if (headers['X-Nitro-Channel'] === undefined) {
      headers['X-Nitro-Channel'] = activeConfig.channel
    }
  }
  if (manifestUrl !== undefined && headers['X-Nitro-Manifest-Url'] === undefined) {
    headers['X-Nitro-Manifest-Url'] = manifestUrl
  }
  return headers
}

/** Checks the remote manifest endpoint for a newer, compatible update. */
export async function checkForUpdateAsync(options?: CheckUpdateOptions): Promise<CheckUpdateResponse> {
  const manifestUrl = options?.manifestUrl ?? activeConfig?.manifestUrl
  if (manifestUrl === undefined || manifestUrl.length === 0) {
    const error = new Error('No manifestUrl configured. Call configureUpdates({ manifestUrl, runtimeVersion }) first.')
    updateState({ checkError: error })
    throw error
  }

  updateState({ isChecking: true, checkError: undefined })
  try {
    const headers = buildRequestHeaders(options?.headers)
    const result = await getBridge().checkForUpdate(manifestUrl, JSON.stringify(headers))
    const checkedAt = new Date()

    if (!result.isAvailable || result.manifestJson === undefined) {
      pendingCheckedUpdate = null
      updateState({
        isChecking: false,
        isUpdateAvailable: false,
        availableUpdate: undefined,
        checkError: undefined,
        lastCheckForUpdateTimeSinceRestart: checkedAt,
      })
      return {
        isAvailable: false,
        isRollBackToEmbedded: false,
        manifest: undefined,
        manifestJson: undefined,
        signature: undefined,
        reason: result.reason,
      }
    }

    let parsedJson: unknown
    try {
      parsedJson = JSON.parse(result.manifestJson)
    } catch (error) {
      const err = new Error(`Invalid manifest JSON from server: ${error instanceof Error ? error.message : String(error)}`)
      updateState({ isChecking: false, checkError: err, lastCheckForUpdateTimeSinceRestart: checkedAt })
      throw err
    }

    const validation = safeValidateManifest(parsedJson)
    if (!validation.ok) {
      pendingCheckedUpdate = null
      updateState({
        isChecking: false,
        isUpdateAvailable: false,
        availableUpdate: undefined,
        lastCheckForUpdateTimeSinceRestart: checkedAt,
      })
      return {
        isAvailable: false,
        isRollBackToEmbedded: false,
        manifest: undefined,
        manifestJson: undefined,
        signature: undefined,
        reason: validation.error,
      }
    }

    const manifest = validation.manifest
    const launch = safeReadLaunchInfo()
    const compatibility = checkManifestCompatibility(manifest, {
      runtimeVersion: activeConfig?.runtimeVersion ?? launch.runtimeVersion,
      channel: activeConfig?.channel ?? launch.channel,
      frameworkId: getRuntimeFrameworkId() ?? launch.frameworkId,
      activeUpdateId: launch.updateId,
      isEmbeddedLaunch: launch.isEmbeddedLaunch,
    })

    if (!compatibility.compatible) {
      pendingCheckedUpdate = null
      updateState({
        isChecking: false,
        isUpdateAvailable: false,
        availableUpdate: undefined,
        lastCheckForUpdateTimeSinceRestart: checkedAt,
      })
      return {
        isAvailable: false,
        isRollBackToEmbedded: false,
        manifest: undefined,
        manifestJson: undefined,
        signature: undefined,
        reason: compatibility.message,
      }
    }

    pendingCheckedUpdate = {
      manifestUrl,
      manifestJson: result.manifestJson,
      signature: result.signature,
      manifest,
    }
    const isRollBackToEmbedded = manifest.directive === 'rollBackToEmbedded'
    updateState({
      isChecking: false,
      isUpdateAvailable: !isRollBackToEmbedded,
      availableUpdate: manifest,
      checkError: undefined,
      lastCheckForUpdateTimeSinceRestart: checkedAt,
    })

    return {
      isAvailable: !isRollBackToEmbedded,
      isRollBackToEmbedded,
      manifest,
      manifestJson: result.manifestJson,
      signature: result.signature,
      reason: undefined,
    }
  } catch (error) {
    const err = error instanceof Error ? error : new Error(String(error))
    updateState({ isChecking: false, checkError: err })
    throw err
  }
}

/** Downloads, verifies, and atomically stages the checked (or explicitly supplied) update. */
export async function fetchUpdateAsync(options?: FetchUpdateOptions): Promise<FetchUpdateResponse> {
  let manifestJson = options?.manifestJson
  let signature = options?.signature
  let manifestUrl = activeConfig?.manifestUrl
  let manifest: UpdateManifest | undefined

  if (manifestJson === undefined) {
    if (pendingCheckedUpdate === null) {
      const check = await checkForUpdateAsync({ headers: options?.headers })
      if (!check.isAvailable && !check.isRollBackToEmbedded) {
        return { isNew: false, isRollBackToEmbedded: false, updateId: undefined, manifest: undefined }
      }
    }
    if (pendingCheckedUpdate === null) {
      return { isNew: false, isRollBackToEmbedded: false, updateId: undefined, manifest: undefined }
    }
    manifestJson = pendingCheckedUpdate.manifestJson
    signature = pendingCheckedUpdate.signature
    manifestUrl = pendingCheckedUpdate.manifestUrl
    manifest = pendingCheckedUpdate.manifest
  } else {
    const validation = safeValidateManifest(JSON.parse(manifestJson))
    if (!validation.ok) {
      const err = new Error(validation.error)
      updateState({ downloadError: err })
      throw err
    }
    manifest = validation.manifest
  }

  // Enforce JS-side frameworkId/runtimeVersion compatibility before touching disk.
  const launch = safeReadLaunchInfo()
  const compatibility = checkManifestCompatibility(manifest, {
    runtimeVersion: activeConfig?.runtimeVersion ?? launch.runtimeVersion,
    channel: activeConfig?.channel ?? launch.channel,
    frameworkId: getRuntimeFrameworkId() ?? launch.frameworkId,
    activeUpdateId: launch.updateId,
    isEmbeddedLaunch: launch.isEmbeddedLaunch,
  })
  if (!compatibility.compatible) {
    const err = new Error(compatibility.message)
    updateState({ downloadError: err })
    throw err
  }

  updateState({ isDownloading: true, downloadError: undefined })
  try {
    const headers = buildRequestHeaders(options?.headers, manifestUrl)
    const stageResult = await getBridge().downloadAndStageUpdate(manifestJson, signature, JSON.stringify(headers))
    if (!stageResult.staged) {
      const err = new Error(stageResult.error ?? 'Failed to download and stage update.')
      updateState({ isDownloading: false, downloadError: err })
      throw err
    }

    pendingCheckedUpdate = null
    updateState({
      isDownloading: false,
      isUpdatePending: true,
      downloadedUpdate: manifest,
      downloadError: undefined,
    })

    return {
      isNew: !stageResult.isRollBackToEmbedded,
      isRollBackToEmbedded: stageResult.isRollBackToEmbedded,
      updateId: stageResult.updateId ?? manifest.id,
      manifest,
    }
  } catch (error) {
    const err = error instanceof Error ? error : new Error(String(error))
    updateState({ isDownloading: false, downloadError: err })
    throw err
  }
}

/** Triggers a native JavaScript runtime reload into the staged (or fallback) bundle. */
export async function reloadAsync(): Promise<void> {
  getBridge().reload()
}

/** Clears the crash-watchdog pending state and promotes the active update to verified known-good. */
export function confirmUpdateReady(): void {
  getBridge().confirmReady()
  updateState({ currentlyRunning: safeReadLaunchInfo() })
}

/** Clears staged and verified updates so the next launch or reload boots the embedded bundle. */
export function rollbackToEmbedded(): void {
  getBridge().rollbackToEmbedded()
  pendingCheckedUpdate = null
  updateState({
    currentlyRunning: safeReadLaunchInfo(),
    isUpdatePending: false,
    downloadedUpdate: undefined,
  })
}

/** Returns whether the active OTA update includes a staged asset with the given name. */
export function hasOtaAsset(name: string): boolean {
  return getBridge().hasAsset(name)
}

/** Reads a staged OTA asset from disk as an `ArrayBuffer`, or `undefined` if not present. */
export async function readOtaAsset(name: string): Promise<ArrayBuffer | undefined> {
  const base64 = await getBridge().readAssetBase64(name)
  if (base64 === undefined) return undefined
  return decodeBase64ToArrayBuffer(base64)
}

/** Returns the active OTA update directory path on disk, or `undefined` when running embedded. */
export function getUpdateDirectory(): string | undefined {
  return getBridge().getUpdateDirectory()
}

/**
 * Registers all staged OTA font assets (`kind === "font"`) with `Fonts.registerFont`.
 * Call before mounting your root screen if an OTA update ships new fonts.
 */
export async function registerOtaFonts(
  registerFont: (name: string, data: ArrayBuffer) => void,
  names?: readonly string[],
): Promise<string[]> {
  const targetNames =
    names ??
    getLaunchInfo()
      .manifest?.assets.filter((asset) => asset.kind === 'font')
      .map((asset) => asset.name) ??
    []
  const registered: string[] = []
  for (const name of targetNames) {
    if (!hasOtaAsset(name)) continue
    const data = await readOtaAsset(name)
    if (data !== undefined) {
      registerFont(name, data)
      registered.push(name)
    }
  }
  return registered
}

/** React hook providing reactive OTA update status (`currentlyRunning`, availability, download progress, errors). */
export function useUpdates(): UpdatesState {
  return useSyncExternalStore(subscribeUpdatesState, getUpdatesStateSnapshot, getUpdatesStateSnapshot)
}

// ---------------------------------------------------------------------------
// Hermes-safe RFC 4648 base64 decoder (zero Node Buffer / DOM atob dependency)
// ---------------------------------------------------------------------------

const BASE64_LOOKUP = (() => {
  const table = new Int16Array(128).fill(-1)
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
  for (let i = 0; i < chars.length; i++) {
    table[chars.charCodeAt(i)] = i
  }
  return table
})()

export function decodeBase64ToArrayBuffer(input: string): ArrayBuffer {
  const cleaned = input.replace(/[\r\n\t ]+/g, '')
  if (cleaned.length === 0) return new ArrayBuffer(0)
  let padding = 0
  if (cleaned.endsWith('==')) padding = 2
  else if (cleaned.endsWith('=')) padding = 1

  const byteLength = Math.floor((cleaned.length * 3) / 4) - padding
  const bytes = new Uint8Array(Math.max(0, byteLength))
  let outIndex = 0

  for (let i = 0; i < cleaned.length; i += 4) {
    const c0 = cleaned.charCodeAt(i)
    const c1 = cleaned.charCodeAt(i + 1)
    const c2 = i + 2 < cleaned.length ? cleaned.charCodeAt(i + 2) : 61
    const c3 = i + 3 < cleaned.length ? cleaned.charCodeAt(i + 3) : 61

    const v0 = c0 < 128 ? BASE64_LOOKUP[c0]! : -1
    const v1 = c1 < 128 ? BASE64_LOOKUP[c1]! : -1
    const v2 = c2 === 61 ? 0 : c2 < 128 ? BASE64_LOOKUP[c2]! : -1
    const v3 = c3 === 61 ? 0 : c3 < 128 ? BASE64_LOOKUP[c3]! : -1

    if (v0 < 0 || v1 < 0 || v2 < 0 || v3 < 0) {
      throw new Error('Invalid base64 character in OTA asset payload.')
    }

    const triple = (v0 << 18) | (v1 << 12) | (v2 << 6) | v3
    if (outIndex < bytes.length) bytes[outIndex++] = (triple >>> 16) & 0xff
    if (outIndex < bytes.length) bytes[outIndex++] = (triple >>> 8) & 0xff
    if (outIndex < bytes.length) bytes[outIndex++] = triple & 0xff
  }

  return bytes.buffer
}
