import { describe, expect, it } from 'bun:test'
import {
  beginWatchdogLaunch,
  confirmWatchdogReady,
  createInitialWatchdogState,
  markWatchdogLaunchFailed,
  rollbackWatchdogToEmbedded,
  stageWatchdogUpdate,
} from '../src/manifest'

describe('crash-watchdog rollback state machine', () => {
  it('boots embedded on fresh install and promotes a healthy staged update to verified', () => {
    let state = createInitialWatchdogState('1.0.0+1')
    const disk = new Set<string>()

    // Cold launch 1: embedded
    const launch1 = beginWatchdogLaunch(state, { availableUpdateIds: disk, embeddedFingerprint: '1.0.0+1' })
    state = launch1.state
    expect(launch1.selectedUpdateId).toBeNull()
    expect(launch1.isEmbeddedLaunch).toBe(true)
    expect(launch1.isEmergencyLaunch).toBe(false)

    // Stage U1
    disk.add('u1')
    state = stageWatchdogUpdate(state, 'u1')
    expect(state.stagedUpdateId).toBe('u1')

    // Cold launch 2: boots U1 and records pending launch attempt before JS runs
    const launch2 = beginWatchdogLaunch(state, { availableUpdateIds: disk, embeddedFingerprint: '1.0.0+1' })
    state = launch2.state
    expect(launch2.selectedUpdateId).toBe('u1')
    expect(launch2.isEmbeddedLaunch).toBe(false)
    expect(state.pendingLaunchUpdateId).toBe('u1')
    expect(state.launchAttempts).toBe(1)

    // JS mounts cleanly and calls confirmReady()
    state = confirmWatchdogReady(state, 'u1')
    expect(state.verifiedUpdateId).toBe('u1')
    expect(state.stagedUpdateId).toBeNull()
    expect(state.pendingLaunchUpdateId).toBeNull()
    expect(state.launchAttempts).toBe(0)
    expect(state.isEmergencyLaunch).toBe(false)
  })

  it('cold crash -> blacklists bad staged update -> falls back to verified -> falls back to embedded', () => {
    const disk = new Set<string>(['u1', 'u2'])
    let state = createInitialWatchdogState('1.0.0+1')

    // Establish U1 as verified known-good
    state = stageWatchdogUpdate(state, 'u1')
    const bootU1 = beginWatchdogLaunch(state, { availableUpdateIds: disk, embeddedFingerprint: '1.0.0+1' })
    state = confirmWatchdogReady(bootU1.state, 'u1')
    expect(state.verifiedUpdateId).toBe('u1')

    // Stage broken update U2
    state = stageWatchdogUpdate(state, 'u2')
    const bootU2 = beginWatchdogLaunch(state, { availableUpdateIds: disk, embeddedFingerprint: '1.0.0+1' })
    state = bootU2.state
    expect(bootU2.selectedUpdateId).toBe('u2')
    expect(state.pendingLaunchUpdateId).toBe('u2')
    expect(state.launchAttempts).toBe(1)

    // Simulate cold native crash (confirmWatchdogReady is NEVER called).
    // Next launch must blacklist U2 and fall back to verified U1!
    const recovery1 = beginWatchdogLaunch(state, { availableUpdateIds: disk, embeddedFingerprint: '1.0.0+1' })
    state = recovery1.state
    expect(recovery1.rolledBackUpdateId).toBe('u2')
    expect(recovery1.selectedUpdateId).toBe('u1')
    expect(recovery1.isEmbeddedLaunch).toBe(false)
    expect(recovery1.isEmergencyLaunch).toBe(true)
    expect(state.blacklistedUpdateIds).toEqual(['u2'])
    expect(state.rollbackCount).toBe(1)
    expect(state.stagedUpdateId).toBeNull()
    expect(state.pendingLaunchUpdateId).toBe('u1')

    // Simulate U1 ALSO cold-crashing before confirmReady().
    // Next launch must blacklist U1 and fall back all the way to embedded!
    const recovery2 = beginWatchdogLaunch(state, { availableUpdateIds: disk, embeddedFingerprint: '1.0.0+1' })
    state = recovery2.state
    expect(recovery2.rolledBackUpdateId).toBe('u1')
    expect(recovery2.selectedUpdateId).toBeNull()
    expect(recovery2.isEmbeddedLaunch).toBe(true)
    expect(recovery2.isEmergencyLaunch).toBe(true)
    expect(state.blacklistedUpdateIds).toEqual(['u2', 'u1'])
    expect(state.rollbackCount).toBe(2)
    expect(state.verifiedUpdateId).toBeNull()
    expect(state.pendingLaunchUpdateId).toBeNull()

    // Embedded calls confirmReady() -> clears persisted emergency flag for subsequent healthy launches
    state = confirmWatchdogReady(state, null)
    const nextHealthy = beginWatchdogLaunch(state, { availableUpdateIds: disk, embeddedFingerprint: '1.0.0+1' })
    expect(nextHealthy.isEmbeddedLaunch).toBe(true)
    expect(nextHealthy.isEmergencyLaunch).toBe(false)
    expect(nextHealthy.state.rollbackCount).toBe(2)
  })

  it('handles synchronous bundle evaluation failure via didFailToLoadBundle', () => {
    const disk = new Set<string>(['u-bad-bytecode'])
    let state = stageWatchdogUpdate(createInitialWatchdogState('1.0.0+1'), 'u-bad-bytecode')

    const boot = beginWatchdogLaunch(state, { availableUpdateIds: disk })
    expect(boot.selectedUpdateId).toBe('u-bad-bytecode')

    // Runtime throws during evaluateFile / runJavaScript and notifies didFailToLoadBundle
    state = markWatchdogLaunchFailed(boot.state, 'u-bad-bytecode', 'Rebuild the app and its bytecode with the same native framework.')
    expect(state.blacklistedUpdateIds).toContain('u-bad-bytecode')
    expect(state.stagedUpdateId).toBeNull()
    expect(state.pendingLaunchUpdateId).toBeNull()
    expect(state.rollbackCount).toBe(1)
    expect(state.isEmergencyLaunch).toBe(true)

    // Refuses to re-stage blacklisted update
    expect(() => stageWatchdogUpdate(state, 'u-bad-bytecode')).toThrow()
  })

  it('resets stale OTA updates when the store binary embeddedFingerprint changes', () => {
    const disk = new Set<string>(['u1'])
    let state = stageWatchdogUpdate(createInitialWatchdogState('1.0.0+1'), 'u1')
    const boot1 = beginWatchdogLaunch(state, { availableUpdateIds: disk, embeddedFingerprint: '1.0.0+1' })
    state = confirmWatchdogReady(boot1.state, 'u1')
    expect(state.verifiedUpdateId).toBe('u1')

    // User installs App Store / Play Store update 1.1.0+2
    const bootAfterUpgrade = beginWatchdogLaunch(state, { availableUpdateIds: disk, embeddedFingerprint: '1.1.0+2' })
    expect(bootAfterUpgrade.selectedUpdateId).toBeNull()
    expect(bootAfterUpgrade.isEmbeddedLaunch).toBe(true)
    expect(bootAfterUpgrade.isEmergencyLaunch).toBe(false)
    expect(bootAfterUpgrade.state.verifiedUpdateId).toBeNull()
    expect(bootAfterUpgrade.state.embeddedFingerprint).toBe('1.1.0+2')
  })

  it('skips staged updates missing from disk and supports manual rollbackToEmbedded', () => {
    let state = stageWatchdogUpdate(createInitialWatchdogState('1.0.0+1'), 'u-missing')
    const boot = beginWatchdogLaunch(state, { availableUpdateIds: new Set() })
    expect(boot.selectedUpdateId).toBeNull()
    expect(boot.isEmbeddedLaunch).toBe(true)
    expect(boot.state.stagedUpdateId).toBeNull()

    const disk = new Set<string>(['u1'])
    state = stageWatchdogUpdate(boot.state, 'u1')
    const boot2 = beginWatchdogLaunch(state, { availableUpdateIds: disk })
    state = confirmWatchdogReady(boot2.state, 'u1')
    expect(state.verifiedUpdateId).toBe('u1')

    state = rollbackWatchdogToEmbedded(state)
    const boot3 = beginWatchdogLaunch(state, { availableUpdateIds: disk })
    expect(boot3.selectedUpdateId).toBeNull()
    expect(boot3.isEmbeddedLaunch).toBe(true)
  })
})
