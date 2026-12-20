/**
 * Pure Hermes-safe manifest schema, strict Zod-free validator, compatibility checks,
 * URL resolver, and crash-watchdog state machine.
 */

export type UpdatePlatform = 'ios' | 'android'
export type UpdateDirective = 'update' | 'rollBackToEmbedded'
export type UpdateAssetKind = 'bitmap' | 'vector' | 'font' | 'other'

export interface UpdateAssetManifest {
  /** Content-addressed NitroUI asset name (e.g. `nitro_image_<sha256>` or `nitro_font_<sha256>`). */
  name: string
  /** Relative or absolute URL to fetch the asset bytes. */
  url: string
  /** Lowercase 64-character hex SHA-256 digest of the exact file bytes. */
  sha256: string
  /** Exact byte size of the asset file. */
  size: number
  /** Optional asset kind used by runtime loaders. */
  kind?: UpdateAssetKind
  /** File extension without leading dot (e.g. `png`, `jpg`, `webp`, `svg`, `ttf`, `otf`). */
  format?: string
  /** Optional display scale factor for bitmap assets. */
  scale?: 1 | 2 | 3
}

export interface UpdateManifest {
  /** Schema version; must be `1`. */
  schemaVersion: 1
  /** Unique immutable update ID matching `^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$`. */
  id: string
  /** Target runtime version (must match the app binary's configured `runtimeVersion`). */
  runtimeVersion: string
  /** Static Hermes framework fingerprint (`globalThis.__nitroUIFramework.id`). */
  frameworkId?: string
  /** Release channel (e.g. `production`, `preview`, `staging`). */
  channel: string
  /** Target mobile platform. */
  platform: UpdatePlatform
  /** ISO-8601 UTC timestamp describing when this update was created. */
  createdAt: string
  /** Optional base URL for resolving relative `bundleUrl` and asset URLs. */
  baseUrl?: string
  /** `update` (default) stages `main.hbc`; `rollBackToEmbedded` clears OTA state and boots embedded. */
  directive?: UpdateDirective
  /** Relative or absolute URL to `main.hbc`. Required when `directive` is not `rollBackToEmbedded`. */
  bundleUrl?: string
  /** Lowercase 64-character hex SHA-256 digest of `main.hbc`. */
  bundleSha256?: string
  /** Exact byte size of `main.hbc`. */
  bundleSize?: number
  /** Assets packaged with this update (images, fonts, etc.). */
  assets: UpdateAssetManifest[]
  /** Arbitrary JSON metadata attached to the update. */
  metadata?: Record<string, unknown>
}

export class ManifestValidationError extends Error {
  override readonly name = 'ManifestValidationError'

  constructor(message: string) {
    super(message)
  }
}

const SAFE_UPDATE_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/
const SAFE_ASSET_NAME_RE = /^[A-Za-z0-9._-]{1,255}$/
const SHA256_HEX_RE = /^[0-9a-f]{64}$/i
const VALID_ASSET_KINDS = new Set<UpdateAssetKind>(['bitmap', 'vector', 'font', 'other'])

export function isSafeUpdateId(id: string): boolean {
  return SAFE_UPDATE_ID_RE.test(id) && !id.includes('..')
}

export function isSafeAssetName(name: string): boolean {
  return SAFE_ASSET_NAME_RE.test(name) && !name.includes('..')
}

export function isSha256Hex(value: string): boolean {
  return SHA256_HEX_RE.test(value)
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readNonEmptyString(obj: Record<string, unknown>, key: string): string {
  const value = obj[key]
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new ManifestValidationError(`Manifest field "${key}" must be a non-empty string.`)
  }
  return value
}

function readOptionalString(obj: Record<string, unknown>, key: string): string | undefined {
  const value = obj[key]
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'string') {
    throw new ManifestValidationError(`Manifest field "${key}" must be a string when provided.`)
  }
  return value.length > 0 ? value : undefined
}

function validateAssetEntry(entry: unknown, index: number): UpdateAssetManifest {
  if (!isPlainRecord(entry)) {
    throw new ManifestValidationError(`Manifest asset at index ${index} must be an object.`)
  }
  const name = readNonEmptyString(entry, 'name')
  if (!isSafeAssetName(name)) {
    throw new ManifestValidationError(`Manifest asset "${name}" has an unsafe identifier.`)
  }
  const url = readNonEmptyString(entry, 'url')
  const sha256Raw = readNonEmptyString(entry, 'sha256')
  if (!isSha256Hex(sha256Raw)) {
    throw new ManifestValidationError(`Manifest asset "${name}" has an invalid sha256 digest.`)
  }
  const size = entry.size
  if (typeof size !== 'number' || !Number.isSafeInteger(size) || size < 0) {
    throw new ManifestValidationError(`Manifest asset "${name}" must have a non-negative integer size.`)
  }

  let kind: UpdateAssetKind | undefined
  if (entry.kind !== undefined && entry.kind !== null) {
    if (typeof entry.kind !== 'string' || !VALID_ASSET_KINDS.has(entry.kind as UpdateAssetKind)) {
      throw new ManifestValidationError(`Manifest asset "${name}" has invalid kind "${String(entry.kind)}".`)
    }
    kind = entry.kind as UpdateAssetKind
  }

  const format = readOptionalString(entry, 'format')

  let scale: 1 | 2 | 3 | undefined
  if (entry.scale !== undefined && entry.scale !== null) {
    if (entry.scale !== 1 && entry.scale !== 2 && entry.scale !== 3) {
      throw new ManifestValidationError(`Manifest asset "${name}" has invalid scale "${String(entry.scale)}".`)
    }
    scale = entry.scale
  }

  const asset: UpdateAssetManifest = {
    name,
    url,
    sha256: sha256Raw.toLowerCase(),
    size,
  }
  if (kind !== undefined) asset.kind = kind
  if (format !== undefined) asset.format = format
  if (scale !== undefined) asset.scale = scale
  return asset
}

/**
 * Strictly validates an untrusted JSON object against the `nitro-updates` v1 manifest schema.
 * Throws {@link ManifestValidationError} on any violation.
 */
export function validateManifest(input: unknown): UpdateManifest {
  if (!isPlainRecord(input)) {
    throw new ManifestValidationError('Manifest must be a JSON object.')
  }

  if (input.schemaVersion !== 1) {
    throw new ManifestValidationError(`Unsupported manifest schemaVersion: ${String(input.schemaVersion)}. Expected 1.`)
  }

  const id = readNonEmptyString(input, 'id')
  if (!isSafeUpdateId(id)) {
    throw new ManifestValidationError(`Manifest id "${id}" is not a safe identifier.`)
  }

  const runtimeVersion = readNonEmptyString(input, 'runtimeVersion')
  const channel = readNonEmptyString(input, 'channel')

  const platform = input.platform
  if (platform !== 'ios' && platform !== 'android') {
    throw new ManifestValidationError(`Manifest platform must be "ios" or "android", got "${String(platform)}".`)
  }

  const createdAt = readNonEmptyString(input, 'createdAt')
  if (Number.isNaN(Date.parse(createdAt))) {
    throw new ManifestValidationError(`Manifest createdAt "${createdAt}" is not a valid ISO-8601 timestamp.`)
  }

  const frameworkId = readOptionalString(input, 'frameworkId')
  if (frameworkId !== undefined && !isSha256Hex(frameworkId)) {
    throw new ManifestValidationError(`Manifest frameworkId "${frameworkId}" must be a 64-character hex SHA-256 digest.`)
  }

  const baseUrl = readOptionalString(input, 'baseUrl')

  let directive: UpdateDirective | undefined
  if (input.directive !== undefined && input.directive !== null) {
    if (input.directive !== 'update' && input.directive !== 'rollBackToEmbedded') {
      throw new ManifestValidationError(`Unsupported manifest directive "${String(input.directive)}".`)
    }
    directive = input.directive
  }

  const isRollback = directive === 'rollBackToEmbedded'
  const bundleUrl = readOptionalString(input, 'bundleUrl')
  const bundleSha256Raw = readOptionalString(input, 'bundleSha256')
  const bundleSizeRaw = input.bundleSize

  let bundleSha256: string | undefined
  let bundleSize: number | undefined

  if (!isRollback) {
    if (bundleUrl === undefined) {
      throw new ManifestValidationError('Update manifest requires a non-empty "bundleUrl".')
    }
    if (bundleSha256Raw === undefined || !isSha256Hex(bundleSha256Raw)) {
      throw new ManifestValidationError('Update manifest requires a valid 64-character hex "bundleSha256".')
    }
    if (typeof bundleSizeRaw !== 'number' || !Number.isSafeInteger(bundleSizeRaw) || bundleSizeRaw <= 0) {
      throw new ManifestValidationError('Update manifest requires a positive integer "bundleSize".')
    }
    bundleSha256 = bundleSha256Raw.toLowerCase()
    bundleSize = bundleSizeRaw
  } else {
    if (bundleSha256Raw !== undefined) {
      if (!isSha256Hex(bundleSha256Raw)) {
        throw new ManifestValidationError('Manifest "bundleSha256" must be a 64-character hex string when provided.')
      }
      bundleSha256 = bundleSha256Raw.toLowerCase()
    }
    if (bundleSizeRaw !== undefined && bundleSizeRaw !== null) {
      if (typeof bundleSizeRaw !== 'number' || !Number.isSafeInteger(bundleSizeRaw) || bundleSizeRaw < 0) {
        throw new ManifestValidationError('Manifest "bundleSize" must be a non-negative integer when provided.')
      }
      bundleSize = bundleSizeRaw
    }
  }

  let assets: UpdateAssetManifest[] = []
  if (input.assets !== undefined && input.assets !== null) {
    if (!Array.isArray(input.assets)) {
      throw new ManifestValidationError('Manifest "assets" must be an array.')
    }
    const seenNames = new Set<string>()
    assets = input.assets.map((entry, idx) => {
      const asset = validateAssetEntry(entry, idx)
      if (seenNames.has(asset.name)) {
        throw new ManifestValidationError(`Duplicate asset name "${asset.name}" in manifest.`)
      }
      seenNames.add(asset.name)
      return asset
    })
  }

  let metadata: Record<string, unknown> | undefined
  if (input.metadata !== undefined && input.metadata !== null) {
    if (!isPlainRecord(input.metadata)) {
      throw new ManifestValidationError('Manifest "metadata" must be a JSON object when provided.')
    }
    metadata = input.metadata
  }

  const manifest: UpdateManifest = {
    schemaVersion: 1,
    id,
    runtimeVersion,
    channel,
    platform,
    createdAt,
    assets,
  }
  if (frameworkId !== undefined) manifest.frameworkId = frameworkId.toLowerCase()
  if (baseUrl !== undefined) manifest.baseUrl = baseUrl
  if (directive !== undefined) manifest.directive = directive
  if (bundleUrl !== undefined) manifest.bundleUrl = bundleUrl
  if (bundleSha256 !== undefined) manifest.bundleSha256 = bundleSha256
  if (bundleSize !== undefined) manifest.bundleSize = bundleSize
  if (metadata !== undefined) manifest.metadata = metadata

  return manifest
}

export function safeValidateManifest(
  input: unknown,
): { ok: true; manifest: UpdateManifest } | { ok: false; error: string } {
  try {
    return { ok: true, manifest: validateManifest(input) }
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    }
  }
}

export function parseManifestJson(json: string): UpdateManifest {
  let parsed: unknown
  try {
    parsed = JSON.parse(json)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    throw new ManifestValidationError(`Manifest is not valid JSON: ${message}`)
  }
  return validateManifest(parsed)
}

export type CompatibilityMismatchReason =
  | 'platform_mismatch'
  | 'runtime_version_mismatch'
  | 'channel_mismatch'
  | 'framework_id_mismatch'
  | 'blacklisted'
  | 'already_running'
  | 'already_embedded'

export type CompatibilityCheckResult =
  | { compatible: true }
  | { compatible: false; reason: CompatibilityMismatchReason; message: string }

export interface CompatibilityExpectation {
  runtimeVersion: string
  channel: string
  platform?: UpdatePlatform
  frameworkId?: string
  activeUpdateId?: string
  isEmbeddedLaunch?: boolean
  blacklistedUpdateIds?: readonly string[]
}

/** Checks whether a validated manifest is compatible with the current device binary and state. */
export function checkManifestCompatibility(
  manifest: UpdateManifest,
  expected: CompatibilityExpectation,
): CompatibilityCheckResult {
  if (expected.platform !== undefined && manifest.platform !== expected.platform) {
    return {
      compatible: false,
      reason: 'platform_mismatch',
      message: `Platform mismatch: manifest targets ${manifest.platform}, device is ${expected.platform}.`,
    }
  }
  if (expected.runtimeVersion.length > 0 && manifest.runtimeVersion !== expected.runtimeVersion) {
    return {
      compatible: false,
      reason: 'runtime_version_mismatch',
      message: `runtimeVersion mismatch: expected ${expected.runtimeVersion}, got ${manifest.runtimeVersion}.`,
    }
  }
  if (expected.channel.length > 0 && manifest.channel !== expected.channel) {
    return {
      compatible: false,
      reason: 'channel_mismatch',
      message: `Channel mismatch: expected ${expected.channel}, got ${manifest.channel}.`,
    }
  }
  if (
    expected.frameworkId !== undefined &&
    expected.frameworkId.length > 0 &&
    manifest.frameworkId !== undefined &&
    manifest.frameworkId.length > 0 &&
    manifest.frameworkId.toLowerCase() !== expected.frameworkId.toLowerCase()
  ) {
    return {
      compatible: false,
      reason: 'framework_id_mismatch',
      message: `frameworkId mismatch: binary has ${expected.frameworkId}, manifest requires ${manifest.frameworkId}.`,
    }
  }
  if (expected.blacklistedUpdateIds?.includes(manifest.id)) {
    return {
      compatible: false,
      reason: 'blacklisted',
      message: `Update ${manifest.id} is blacklisted after a previous launch failure.`,
    }
  }
  if (manifest.directive === 'rollBackToEmbedded') {
    if (expected.isEmbeddedLaunch === true) {
      return {
        compatible: false,
        reason: 'already_embedded',
        message: 'Already running the embedded bundle.',
      }
    }
    return { compatible: true }
  }
  if (expected.activeUpdateId !== undefined && manifest.id === expected.activeUpdateId) {
    return {
      compatible: false,
      reason: 'already_running',
      message: `Already running update ${manifest.id}.`,
    }
  }
  return { compatible: true }
}

/** Resolves a manifest bundle or asset URL against an optional base URL (e.g. manifest URL). */
export function resolveManifestAssetUrl(rawUrl: string, baseUrl?: string): string {
  const hasScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(rawUrl)
  if (hasScheme) {
    if (!/^https?:\/\//i.test(rawUrl)) {
      throw new ManifestValidationError(`Unsupported URL scheme: ${rawUrl}`)
    }
    return rawUrl
  }
  if (baseUrl === undefined || baseUrl.length === 0) {
    throw new ManifestValidationError(`Cannot resolve relative URL "${rawUrl}" without a baseUrl.`)
  }
  if (!/^https?:\/\//i.test(baseUrl)) {
    throw new ManifestValidationError(`Unsupported baseUrl scheme: ${baseUrl}`)
  }
  const normalizedBase = baseUrl.endsWith('/')
    ? baseUrl
    : baseUrl.slice(0, baseUrl.lastIndexOf('/') + 1)
  const cleanedPath = rawUrl.replace(/^\.\//, '').replace(/^\//, '')
  return `${normalizedBase}${cleanedPath}`
}

// ---------------------------------------------------------------------------
// Two-phase crash-watchdog state machine (mirrors UpdateStore.swift & UpdateStore.kt)
// ---------------------------------------------------------------------------

export interface WatchdogState {
  stagedUpdateId: string | null
  verifiedUpdateId: string | null
  pendingLaunchUpdateId: string | null
  launchAttempts: number
  blacklistedUpdateIds: string[]
  rollbackCount: number
  isEmergencyLaunch: boolean
  lastError: string | null
  embeddedFingerprint: string | null
}

export interface WatchdogLaunchDecision {
  state: WatchdogState
  /** Selected update ID to boot, or `null` to boot the embedded bundle. */
  selectedUpdateId: string | null
  /** Whether the launch fell back to embedded. */
  isEmbeddedLaunch: boolean
  /** Whether this launch is recovering from a crash or load failure. */
  isEmergencyLaunch: boolean
  /** ID blacklisted during this launch resolution (if previous launch crashed unconfirmed). */
  rolledBackUpdateId: string | null
}

export function createInitialWatchdogState(embeddedFingerprint: string | null = null): WatchdogState {
  return {
    stagedUpdateId: null,
    verifiedUpdateId: null,
    pendingLaunchUpdateId: null,
    launchAttempts: 0,
    blacklistedUpdateIds: [],
    rollbackCount: 0,
    isEmergencyLaunch: false,
    lastError: null,
    embeddedFingerprint,
  }
}

export function stageWatchdogUpdate(state: WatchdogState, updateId: string): WatchdogState {
  if (!isSafeUpdateId(updateId)) {
    throw new ManifestValidationError(`Unsafe update id: ${updateId}`)
  }
  if (state.blacklistedUpdateIds.includes(updateId)) {
    throw new ManifestValidationError(`Cannot stage blacklisted update ${updateId}.`)
  }
  return {
    ...state,
    stagedUpdateId: updateId,
  }
}

/**
 * Resolves which bundle to boot on launch and records the pending launch attempt BEFORE
 * Hermes executes JavaScript. Mirrors `UpdateStore.resolveLaunchBundleURL()` / `resolveLaunchBundlePath()`.
 */
export function beginWatchdogLaunch(
  previous: WatchdogState,
  options: {
    availableUpdateIds: ReadonlySet<string>
    embeddedFingerprint?: string | null
    maxLaunchAttempts?: number
  },
): WatchdogLaunchDecision {
  const maxAttempts = options.maxLaunchAttempts ?? 1
  let next: WatchdogState = {
    ...previous,
    blacklistedUpdateIds: [...previous.blacklistedUpdateIds],
  }
  let rolledBackUpdateId: string | null = null

  // Reset stale OTA state if the store binary version changed.
  if (
    options.embeddedFingerprint !== undefined &&
    next.embeddedFingerprint !== null &&
    next.embeddedFingerprint !== options.embeddedFingerprint
  ) {
    next = createInitialWatchdogState(options.embeddedFingerprint)
  } else if (options.embeddedFingerprint !== undefined && next.embeddedFingerprint === null) {
    next.embeddedFingerprint = options.embeddedFingerprint
  }

  // Phase 1: If the previous launch never called confirmReady(), blacklist it and trigger rollback.
  if (next.pendingLaunchUpdateId !== null && next.launchAttempts >= maxAttempts) {
    const failedId = next.pendingLaunchUpdateId
    rolledBackUpdateId = failedId
    if (!next.blacklistedUpdateIds.includes(failedId)) {
      next.blacklistedUpdateIds.push(failedId)
    }
    if (next.stagedUpdateId === failedId) next.stagedUpdateId = null
    if (next.verifiedUpdateId === failedId) next.verifiedUpdateId = null
    next.pendingLaunchUpdateId = null
    next.launchAttempts = 0
    next.rollbackCount += 1
    next.isEmergencyLaunch = true
    next.lastError = 'Previous launch crashed before confirmReady().'
  }

  // Phase 2: Select candidate (staged -> verified -> embedded).
  const blacklisted = new Set(next.blacklistedUpdateIds)
  let candidate: string | null = null

  if (next.stagedUpdateId !== null) {
    if (!blacklisted.has(next.stagedUpdateId) && options.availableUpdateIds.has(next.stagedUpdateId)) {
      candidate = next.stagedUpdateId
    } else {
      next.stagedUpdateId = null
    }
  }

  if (candidate === null && next.verifiedUpdateId !== null) {
    if (!blacklisted.has(next.verifiedUpdateId) && options.availableUpdateIds.has(next.verifiedUpdateId)) {
      candidate = next.verifiedUpdateId
    } else {
      next.verifiedUpdateId = null
    }
  }

  if (candidate === null) {
    next.pendingLaunchUpdateId = null
    next.launchAttempts = 0
    return {
      state: next,
      selectedUpdateId: null,
      isEmbeddedLaunch: true,
      isEmergencyLaunch: next.isEmergencyLaunch,
      rolledBackUpdateId,
    }
  }

  if (next.pendingLaunchUpdateId === candidate) {
    next.launchAttempts += 1
  } else {
    next.pendingLaunchUpdateId = candidate
    next.launchAttempts = 1
  }

  return {
    state: next,
    selectedUpdateId: candidate,
    isEmbeddedLaunch: false,
    isEmergencyLaunch: next.isEmergencyLaunch,
    rolledBackUpdateId,
  }
}

/** Records a synchronous JS evaluation failure caught by `BundleLoader.didFailToLoadBundle`. */
export function markWatchdogLaunchFailed(
  previous: WatchdogState,
  failedUpdateId: string,
  errorMessage: string,
): WatchdogState {
  const blacklisted = previous.blacklistedUpdateIds.includes(failedUpdateId)
    ? [...previous.blacklistedUpdateIds]
    : [...previous.blacklistedUpdateIds, failedUpdateId]

  return {
    ...previous,
    stagedUpdateId: previous.stagedUpdateId === failedUpdateId ? null : previous.stagedUpdateId,
    verifiedUpdateId: previous.verifiedUpdateId === failedUpdateId ? null : previous.verifiedUpdateId,
    pendingLaunchUpdateId: null,
    launchAttempts: 0,
    blacklistedUpdateIds: blacklisted,
    rollbackCount: previous.rollbackCount + 1,
    isEmergencyLaunch: true,
    lastError: errorMessage,
  }
}

/** Promotes the running update to verified known-good and clears the pending crash watchdog flag. */
export function confirmWatchdogReady(previous: WatchdogState, activeUpdateId: string | null): WatchdogState {
  return {
    ...previous,
    verifiedUpdateId: activeUpdateId !== null ? activeUpdateId : previous.verifiedUpdateId,
    stagedUpdateId: activeUpdateId !== null && previous.stagedUpdateId === activeUpdateId ? null : previous.stagedUpdateId,
    pendingLaunchUpdateId: null,
    launchAttempts: 0,
    isEmergencyLaunch: false,
  }
}

/** Clears staged and verified OTA updates so the next launch boots the embedded bundle. */
export function rollbackWatchdogToEmbedded(previous: WatchdogState): WatchdogState {
  return {
    ...previous,
    stagedUpdateId: null,
    verifiedUpdateId: null,
    pendingLaunchUpdateId: null,
    launchAttempts: 0,
    isEmergencyLaunch: false,
  }
}
