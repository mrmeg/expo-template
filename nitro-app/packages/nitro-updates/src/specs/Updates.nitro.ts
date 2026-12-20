import { Android, iOS, type HybridObject } from 'nitro-core'

export * from '#nitro/Updates'

/** Launch metadata describing the currently running bundle and rollback state. */
export interface LaunchInfo {
  updateId: string | undefined
  isEmbeddedLaunch: boolean
  runtimeVersion: string
  frameworkId: string | undefined
  channel: string
  createdAt: string | undefined
  isEmergencyLaunch: boolean
  rollbackCount: number
  manifestJson: string | undefined
}

/** Result of checking a remote manifest URL for an applicable update. */
export interface UpdateCheckResult {
  isAvailable: boolean
  manifestJson: string | undefined
  signature: string | undefined
  reason: string | undefined
}

/** Result of downloading, verifying, and atomically staging an update. */
export interface StageResult {
  staged: boolean
  updateId: string | undefined
  isRollBackToEmbedded: boolean
  manifestJson: string | undefined
  error: string | undefined
}

/**
 * Self-hostable over-the-air Hermes bytecode update engine with signature
 * verification and crash-rollback protection.
 */
@Android({
  language: 'kotlin',
  implementation: { className: 'HybridUpdates' },
})
@iOS({
  language: 'swift',
  implementation: {
    className: 'HybridUpdates',
  },
})
export declare class Updates extends HybridObject {
  /** Configures signature verification, runtime version, and release channel. */
  static configure(publicKeyBase64: string | undefined, runtimeVersion: string, channel: string): void

  /** Returns launch metadata for the currently booted bundle. */
  static getLaunchInfo(): LaunchInfo

  /** Checks a remote manifest endpoint for a newer compatible update. */
  static checkForUpdate(manifestUrl: string, headersJson: string): Promise<UpdateCheckResult>

  /** Downloads, verifies Ed25519 signature and SHA-256 hashes, and atomically stages an update. */
  static downloadAndStageUpdate(manifestJson: string, signature: string | undefined, headersJson: string): Promise<StageResult>

  /** Clears crash-watchdog pending state and promotes the running update to verified known-good. */
  static confirmReady(): void

  /** Reloads the JavaScript runtime into the staged or fallback bundle. */
  static reload(): void

  /** Clears staged and verified updates so the next launch boots the embedded bundle. */
  static rollbackToEmbedded(): void

  /** Returns whether the active OTA update contains a staged asset with the given name. */
  static hasAsset(name: string): boolean

  /** Reads a staged OTA asset as a base64 string, or undefined if not present. */
  static readAssetBase64(name: string): Promise<string | undefined>

  /** Returns the filesystem directory of the active OTA update, or undefined when running embedded. */
  static getUpdateDirectory(): string | undefined
}
