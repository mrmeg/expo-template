/**
 * Drop-in `expo-updates` compatibility adapter backed by `nitro-updates`.
 *
 * Allows apps and shared code written against `expo-updates` to run unmodified on NitroUI
 * by pointing `expo-updates` at `nitro-updates/expo-compat`.
 */
import {
  checkForUpdateAsync as coreCheckForUpdateAsync,
  confirmUpdateReady,
  configureUpdates,
  fetchUpdateAsync as coreFetchUpdateAsync,
  getUpdatesStateSnapshot,
  isUpdatesConfigured,
  reloadAsync,
  rollbackToEmbedded,
  subscribeUpdatesState,
  useUpdates as coreUseUpdates,
  type CheckUpdateOptions,
  type FetchUpdateOptions,
  type UpdateManifest,
  type UpdatesState,
} from './index'

export type ExpoUpdateCheckResult =
  | {
      isAvailable: true
      manifest: UpdateManifest
      isRollBackToEmbedded: false
      reason?: undefined
    }
  | {
      isAvailable: false
      manifest?: undefined
      isRollBackToEmbedded: false
      reason?: string
    }
  | {
      isAvailable: false
      manifest: UpdateManifest
      isRollBackToEmbedded: true
      reason?: undefined
    }

export interface ExpoFetchUpdateResult {
  isNew: boolean
  isRollBackToEmbedded: boolean
  manifest?: UpdateManifest
}

export interface ExpoCurrentlyRunningInfo {
  updateId?: string
  channel?: string
  createdAt?: Date
  isEmbeddedLaunch: boolean
  isEmergencyLaunch: boolean
  runtimeVersion?: string
  manifest?: Partial<UpdateManifest>
}

export interface ExpoUseUpdatesReturnType {
  currentlyRunning: ExpoCurrentlyRunningInfo
  isUpdateAvailable: boolean
  isUpdatePending: boolean
  isChecking: boolean
  isDownloading: boolean
  availableUpdate?: {
    type: 'normal' | 'rollback'
    updateId?: string
    createdAt?: Date
    manifest?: UpdateManifest
  }
  downloadedUpdate?: {
    type: 'normal' | 'rollback'
    updateId?: string
    createdAt?: Date
    manifest?: UpdateManifest
  }
  checkError?: Error
  downloadError?: Error
  lastCheckForUpdateTimeSinceRestart?: Date
}

function parseDate(iso: string | undefined): Date | null {
  if (iso === undefined || iso.length === 0) return null
  const parsed = new Date(iso)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

function computeIsEnabled(): boolean {
  const isDev = typeof (globalThis as { __DEV__?: unknown }).__DEV__ === 'boolean'
    ? Boolean((globalThis as { __DEV__?: boolean }).__DEV__)
    : false
  if (isDev) return false
  const running = getUpdatesStateSnapshot().currentlyRunning
  return isUpdatesConfigured() || running.updateId !== undefined || running.runtimeVersion.length > 0
}

/** Active update ID, or `null` when running the embedded bundle. */
export let updateId: string | null = null
/** Configured or booted binary runtime version, or `null` if unavailable. */
export let runtimeVersion: string | null = null
/** Release channel name, or `null` if unset. */
export let channel: string | null = null
/** `true` when the app booted from the binary's embedded bundle. */
export let isEmbeddedLaunch = true
/** `true` when the current launch recovered from a failed OTA launch. */
export let isEmergencyLaunch = false
/** `true` when OTA updates are active in this build. */
export let isEnabled = false
/** Creation date of the running OTA update, or `null` for embedded launches. */
export let createdAt: Date | null = null
/** Parsed manifest of the active OTA update, or an empty object when embedded. */
export let manifest: Partial<UpdateManifest> = {}

/** Synchronizes exported module bindings with the latest native launch snapshot. */
export function refreshExpoCompatState(): void {
  const info = getUpdatesStateSnapshot().currentlyRunning
  updateId = info.updateId ?? null
  runtimeVersion = info.runtimeVersion.length > 0 ? info.runtimeVersion : null
  channel = info.channel.length > 0 ? info.channel : null
  isEmbeddedLaunch = info.isEmbeddedLaunch
  isEmergencyLaunch = info.isEmergencyLaunch
  isEnabled = computeIsEnabled()
  createdAt = parseDate(info.createdAt)
  manifest = info.manifest ?? {}
}

subscribeUpdatesState(refreshExpoCompatState)
refreshExpoCompatState()

export async function checkForUpdateAsync(options?: CheckUpdateOptions): Promise<ExpoUpdateCheckResult> {
  const result = await coreCheckForUpdateAsync(options)
  if (result.isRollBackToEmbedded && result.manifest !== undefined) {
    return {
      isAvailable: false,
      isRollBackToEmbedded: true,
      manifest: result.manifest,
    }
  }
  if (result.isAvailable && result.manifest !== undefined) {
    return {
      isAvailable: true,
      isRollBackToEmbedded: false,
      manifest: result.manifest,
    }
  }
  return {
    isAvailable: false,
    isRollBackToEmbedded: false,
    reason: result.reason,
  }
}

export async function fetchUpdateAsync(options?: FetchUpdateOptions): Promise<ExpoFetchUpdateResult> {
  const result = await coreFetchUpdateAsync(options)
  return {
    isNew: result.isNew,
    isRollBackToEmbedded: result.isRollBackToEmbedded,
    manifest: result.manifest,
  }
}

function toExpoUseUpdates(state: UpdatesState): ExpoUseUpdatesReturnType {
  const running = state.currentlyRunning
  const available = state.availableUpdate
  const downloaded = state.downloadedUpdate
  return {
    currentlyRunning: {
      updateId: running.updateId,
      channel: running.channel || undefined,
      createdAt: parseDate(running.createdAt) ?? undefined,
      isEmbeddedLaunch: running.isEmbeddedLaunch,
      isEmergencyLaunch: running.isEmergencyLaunch,
      runtimeVersion: running.runtimeVersion || undefined,
      manifest: running.manifest,
    },
    isUpdateAvailable: state.isUpdateAvailable,
    isUpdatePending: state.isUpdatePending,
    isChecking: state.isChecking,
    isDownloading: state.isDownloading,
    availableUpdate: available === undefined
      ? undefined
      : {
          type: available.directive === 'rollBackToEmbedded' ? 'rollback' : 'normal',
          updateId: available.id,
          createdAt: parseDate(available.createdAt) ?? undefined,
          manifest: available,
        },
    downloadedUpdate: downloaded === undefined
      ? undefined
      : {
          type: downloaded.directive === 'rollBackToEmbedded' ? 'rollback' : 'normal',
          updateId: downloaded.id,
          createdAt: parseDate(downloaded.createdAt) ?? undefined,
          manifest: downloaded,
        },
    checkError: state.checkError,
    downloadError: state.downloadError,
    lastCheckForUpdateTimeSinceRestart: state.lastCheckForUpdateTimeSinceRestart,
  }
}

export function useUpdates(): ExpoUseUpdatesReturnType {
  return toExpoUseUpdates(coreUseUpdates())
}

export {
  configureUpdates,
  confirmUpdateReady,
  reloadAsync,
  rollbackToEmbedded,
}

const expoUpdatesCompat = {
  get updateId() {
    return updateId
  },
  get runtimeVersion() {
    return runtimeVersion
  },
  get channel() {
    return channel
  },
  get isEmbeddedLaunch() {
    return isEmbeddedLaunch
  },
  get isEmergencyLaunch() {
    return isEmergencyLaunch
  },
  get isEnabled() {
    return isEnabled
  },
  get createdAt() {
    return createdAt
  },
  get manifest() {
    return manifest
  },
  checkForUpdateAsync,
  fetchUpdateAsync,
  reloadAsync,
  useUpdates,
  configureUpdates,
  confirmUpdateReady,
  rollbackToEmbedded,
}

export default expoUpdatesCompat
