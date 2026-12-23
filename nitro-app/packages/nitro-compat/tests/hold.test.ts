import { afterEach, describe, expect, jest, test } from 'bun:test'
import { createNavigationHold, whenRootAppeared, type HoldHost } from '../src/shims/expo-router/hold'

/** How long the native stack needs after a call that moves it. */
const SETTLE = 600

/**
 * A router that records what it is asked to run. A call named `tab…` moves nothing on the native
 * stack; any other needs `SETTLE` before the next. Waits end only when the test ends them.
 */
function fakeRouter() {
  const ran: string[] = []
  const failures: string[] = []
  const appearing: Array<{ done: () => void; stopped: boolean }> = []
  const settling: Array<{ ms: number; done: () => void; stopped: boolean }> = []
  let mounted: object | null = null
  let ready = false
  let active = true
  const resuming: Array<{ done: () => void; stopped: boolean }> = []
  const host: HoldHost<string> = {
    navigator: () => mounted,
    ready: () => ready,
    active: () => active,
    whenActive(done) {
      const wait = { done: done, stopped: false }
      resuming.push(wait)
      return () => {
        wait.stopped = true
      }
    },
    run(call) {
      if (call.startsWith('throw')) throw new Error(call)
      ran.push(call)
      return call.startsWith('tab') ? 0 : SETTLE
    },
    whenAppeared(done) {
      const wait = { done: done, stopped: false }
      appearing.push(wait)
      return () => {
        wait.stopped = true
      }
    },
    wait(ms, done) {
      const wait = { ms: ms, done: done, stopped: false }
      settling.push(wait)
      return () => {
        wait.stopped = true
      }
    },
    failed(call) {
      failures.push(call)
    },
  }
  const hold = createNavigationHold(host)
  return {
    hold: hold,
    ran: ran,
    failures: failures,
    appearing: appearing,
    settling: settling,
    resuming: resuming,
    /** The app leaves the foreground. */
    leave() {
      active = false
    },
    /** The app is back in the foreground, and whatever waited for that hears it. */
    comeBack() {
      active = true
      for (const wait of [...resuming]) if (!wait.stopped) wait.done()
    },
    /** Mounts a navigator that is ready and tells the hold, as the container's `ready` event does. */
    mount() {
      mounted = {}
      ready = true
      hold.look()
    },
    /** Mounts or unmounts without telling the hold: it finds out at its next look. */
    mountQuietly() {
      mounted = {}
      ready = true
    },
    /** Mounts a navigator that cannot take calls yet. Nothing tells the hold: a container says only that it is ready. */
    attach() {
      mounted = {}
      ready = false
    },
    /** The mounted navigator can take calls now, and says so. */
    becomeReady() {
      ready = true
      hold.look()
    },
    /** The container's navigators unmount and it stays. Nothing tells the hold. */
    loseNavigators() {
      ready = false
    },
    unmount() {
      mounted = null
      ready = false
      hold.look()
    },
    unmountQuietly() {
      mounted = null
      ready = false
    },
    /** The newest wait for a first screen ends: it has appeared. */
    appear() {
      appearing[appearing.length - 1]!.done()
    },
    /** The newest wait between two calls ends. */
    settle() {
      settling[settling.length - 1]!.done()
    },
  }
}

describe('calls made before the first screen is up', () => {
  test('a call with no navigator waits, then runs once the first screen has appeared', () => {
    const router = fakeRouter()
    router.hold.submit('push /units/7')
    expect(router.ran).toEqual([])
    expect(router.hold.held).toBe(1)

    router.mount()
    expect(router.ran).toEqual([])

    router.appear()
    expect(router.ran).toEqual(['push /units/7'])
    expect(router.hold.held).toBe(0)
  })

  test('a call made while the first screen is appearing waits for it', () => {
    const router = fakeRouter()
    router.mount()
    router.hold.submit('push /units/7')
    expect(router.ran).toEqual([])

    router.appear()
    expect(router.ran).toEqual(['push /units/7'])
  })

  test('once the first screen is up and nothing is held, a call runs at once', () => {
    const router = fakeRouter()
    router.mount()
    router.appear()
    router.hold.submit('push /a')
    router.hold.submit('push /b')
    expect(router.ran).toEqual(['push /a', 'push /b'])
    expect(router.settling).toEqual([])
  })

  test('held calls run in the order they were made, each after the one before has settled', () => {
    const router = fakeRouter()
    router.hold.submit('push /a')
    router.hold.submit('replace /b')
    router.mount()
    router.hold.submit('push /c')
    router.appear()

    // One native transition at a time: the replace waits for the push to settle.
    expect(router.ran).toEqual(['push /a'])
    expect(router.settling.map(wait => wait.ms)).toEqual([SETTLE])
    router.settle()
    expect(router.ran).toEqual(['push /a', 'replace /b'])
    router.settle()
    expect(router.ran).toEqual(['push /a', 'replace /b', 'push /c'])
    router.settle()
    expect(router.hold.held).toBe(0)
  })

  test('a call that moves nothing on the native stack is not waited for', () => {
    const router = fakeRouter()
    router.hold.submit('tab media')
    router.hold.submit('push /a')
    router.mount()
    router.appear()
    expect(router.ran).toEqual(['tab media', 'push /a'])
  })

  test('back and dismissAll are held like the rest, in their place', () => {
    const router = fakeRouter()
    router.hold.submit('push /a')
    router.hold.submit('back')
    router.hold.submit('push /b')
    router.hold.submit('dismissAll')
    router.mount()
    router.appear()
    router.settle()
    router.settle()
    router.settle()
    expect(router.ran).toEqual(['push /a', 'back', 'push /b', 'dismissAll'])
  })

  test('a call made while held calls are running joins the end', () => {
    const router = fakeRouter()
    router.hold.submit('push /a')
    router.mount()
    router.appear()
    expect(router.ran).toEqual(['push /a'])

    // The push is still settling: a link that arrives now must not overtake or collide with it.
    router.hold.submit('navigate /link')
    expect(router.ran).toEqual(['push /a'])
    router.settle()
    expect(router.ran).toEqual(['push /a', 'navigate /link'])

    // After the last one has settled, calls run at once again.
    router.settle()
    router.hold.submit('push /later')
    expect(router.ran).toEqual(['push /a', 'navigate /link', 'push /later'])
  })

  test('a call is never run twice', () => {
    const router = fakeRouter()
    router.hold.submit('push /a')
    router.mount()
    router.hold.look()
    router.hold.look()
    expect(router.appearing.length).toBe(1)

    router.appear()
    router.appear()
    router.hold.look()
    expect(router.ran).toEqual(['push /a'])

    // A wait that ends twice runs nothing more.
    router.settle()
    router.settle()
    expect(router.ran).toEqual(['push /a'])
  })

  test('a held call that throws is reported, and the calls after it still run', () => {
    const router = fakeRouter()
    router.hold.submit('throw /bad')
    router.hold.submit('push /a')
    router.mount()
    router.appear()
    expect(router.failures).toEqual(['throw /bad'])
    expect(router.ran).toEqual(['push /a'])
  })

  test('a call that throws when run at once throws to its caller', () => {
    const router = fakeRouter()
    router.mount()
    router.appear()
    expect(() => router.hold.submit('throw /bad')).toThrow('throw /bad')
    expect(router.failures).toEqual([])
  })
})

describe('a navigator that is mounted and not ready yet', () => {
  test('a call made then waits for it to be ready, and then for its first screen', () => {
    const router = fakeRouter()
    router.attach()
    router.hold.submit('push /units/7')
    expect(router.hold.held).toBe(1)
    // The first screen is not waited for until there is one on its way.
    expect(router.appearing.length).toBe(0)

    router.becomeReady()
    expect(router.appearing.length).toBe(1)
    expect(router.ran).toEqual([])
    router.appear()
    expect(router.ran).toEqual(['push /units/7'])
  })

  test('a call made then is its own: gone before it was ready, the next navigator does not get the call', () => {
    const router = fakeRouter()
    router.attach()
    router.hold.submit('push /units/7')

    // It never said it was ready, and nothing said it went. Another is there in its place.
    router.unmountQuietly()
    router.mount()
    expect(router.hold.held).toBe(0)
    router.appear()
    expect(router.ran).toEqual([])
  })

  test('a call made before any navigator mounted is still for the first one', () => {
    const router = fakeRouter()
    router.hold.submit('push /units/7')
    router.attach()
    router.hold.submit('push /settings')
    router.becomeReady()
    router.appear()
    router.settle()
    expect(router.ran).toEqual(['push /units/7', 'push /settings'])
  })
})

describe('a container that loses its navigators and stays mounted', () => {
  test('a first screen that was on its way no longer opens the hold', () => {
    const router = fakeRouter()
    router.mount()
    router.hold.submit('push /a')
    router.loseNavigators()

    // The wait for the first screen ends anyway. There is nothing ready to run the call on.
    router.appear()
    expect(router.ran).toEqual([])
    // The call is still the container's, and waits for its next first screen.
    expect(router.hold.held).toBe(1)

    router.becomeReady()
    expect(router.appearing.length).toBe(2)
    router.appear()
    expect(router.ran).toEqual(['push /a'])
  })

  test('a call made after they went is held, not run on a container that cannot take it', () => {
    const router = fakeRouter()
    router.mount()
    router.appear()
    router.loseNavigators()
    router.hold.submit('push /a')
    expect(router.ran).toEqual([])
    expect(router.hold.held).toBe(1)

    router.becomeReady()
    router.appear()
    expect(router.ran).toEqual(['push /a'])
  })

  test('held calls stop part way when they go while the calls run, and the rest run once it is ready again', () => {
    const router = fakeRouter()
    router.hold.submit('push /a')
    router.hold.submit('push /b')
    router.mount()
    router.appear()
    expect(router.ran).toEqual(['push /a'])

    router.loseNavigators()
    router.settle()
    expect(router.ran).toEqual(['push /a'])
    expect(router.hold.held).toBe(1)

    router.becomeReady()
    router.appear()
    expect(router.ran).toEqual(['push /a', 'push /b'])
  })
})

describe('held calls and the foreground', () => {
  test('a held call is not run out of the foreground: the rest wait for the app to be back', () => {
    const router = fakeRouter()
    router.hold.submit('push /a')
    router.hold.submit('push /b')
    router.hold.submit('push /c')
    router.mount()
    router.appear()
    expect(router.ran).toEqual(['push /a'])

    // The app goes to the background while the first push settles.
    router.leave()
    router.settle()
    expect(router.ran).toEqual(['push /a'])
    expect(router.hold.held).toBe(2)

    router.comeBack()
    expect(router.ran).toEqual(['push /a', 'push /b'])
    router.settle()
    expect(router.ran).toEqual(['push /a', 'push /b', 'push /c'])
  })

  test('a call made while the rest wait for the foreground joins the end', () => {
    const router = fakeRouter()
    router.hold.submit('push /a')
    router.hold.submit('push /b')
    router.mount()
    router.appear()
    router.leave()
    router.settle()

    router.hold.submit('push /c')
    expect(router.ran).toEqual(['push /a'])
    router.comeBack()
    router.settle()
    expect(router.ran).toEqual(['push /a', 'push /b', 'push /c'])
  })

  test('a call made in the background once the first screen is up waits for the app to be back', () => {
    const router = fakeRouter()
    router.mount()
    router.appear()
    router.leave()
    router.hold.submit('push /a')
    router.hold.submit('push /b')
    expect(router.ran).toEqual([])
    expect(router.hold.held).toBe(2)

    // Back in front, they run one at a time, as calls held for the first screen do.
    router.comeBack()
    expect(router.ran).toEqual(['push /a'])
    router.settle()
    expect(router.ran).toEqual(['push /a', 'push /b'])
    router.settle()
    expect(router.hold.held).toBe(0)

    // And calls run at once again.
    router.hold.submit('push /c')
    expect(router.ran).toEqual(['push /a', 'push /b', 'push /c'])
  })

  test('a call held in the background goes with its navigator', () => {
    const router = fakeRouter()
    router.mount()
    router.appear()
    router.leave()
    router.hold.submit('push /a')
    router.unmount()
    expect(router.resuming[0]!.stopped).toBe(true)
    router.mount()
    router.comeBack()
    router.appear()
    expect(router.ran).toEqual([])
  })

  test('a wait that ends twice runs one call, not two', () => {
    const router = fakeRouter()
    router.hold.submit('push /a')
    router.hold.submit('push /b')
    router.hold.submit('push /c')
    router.hold.submit('push /d')
    router.mount()
    router.appear()
    router.leave()
    router.settle()
    router.comeBack()
    // The app says it is active a second time while the push it let through is settling.
    router.comeBack()
    expect(router.ran).toEqual(['push /a', 'push /b'])

    const settled = router.settling[router.settling.length - 1]!
    settled.done()
    settled.done()
    expect(router.ran).toEqual(['push /a', 'push /b', 'push /c'])
  })

  test('a wait that is over is not stopped again when the navigator goes', () => {
    const router = fakeRouter()
    router.hold.submit('push /a')
    router.mount()
    router.appear()
    router.settle()
    router.unmount()
    expect(router.settling[0]!.stopped).toBe(false)
  })

  test('the wait for the foreground is stopped with the navigator', () => {
    const router = fakeRouter()
    router.hold.submit('push /a')
    router.hold.submit('push /b')
    router.mount()
    router.appear()
    router.leave()
    router.settle()
    expect(router.resuming.length).toBe(1)

    router.unmount()
    expect(router.resuming[0]!.stopped).toBe(true)
    // Back in the foreground with a wait that was not removed: nothing runs.
    router.resuming[0]!.done()
    expect(router.ran).toEqual(['push /a'])
  })
})

describe('a navigator that goes away', () => {
  test('calls held for it are dropped, and its waits are stopped', () => {
    const router = fakeRouter()
    router.mount()
    router.hold.submit('push /units/7')
    router.unmount()
    expect(router.hold.held).toBe(0)
    expect(router.appearing[0]!.stopped).toBe(true)

    // The wait ending anyway runs nothing.
    router.appearing[0]!.done()
    expect(router.ran).toEqual([])
  })

  test('the next navigator does not get them', () => {
    const router = fakeRouter()
    router.mount()
    router.hold.submit('push /units/7')
    router.unmount()
    router.mount()
    router.appear()
    expect(router.ran).toEqual([])
  })

  test('a call made after it went waits for the next navigator', () => {
    const router = fakeRouter()
    router.mount()
    router.hold.submit('push /old')
    router.unmountQuietly()
    // This call is the first to notice. It drops the old one and waits itself.
    router.hold.submit('push /new')
    expect(router.hold.held).toBe(1)

    router.mount()
    router.appear()
    expect(router.ran).toEqual(['push /new'])
  })

  test('held calls stop part way when it goes while they run', () => {
    const router = fakeRouter()
    router.hold.submit('push /a')
    router.hold.submit('push /b')
    router.mount()
    router.appear()
    expect(router.ran).toEqual(['push /a'])

    router.unmountQuietly()
    router.settle()
    expect(router.ran).toEqual(['push /a'])
    expect(router.hold.held).toBe(0)
  })

  test('a wait left over from it does not run the next navigator\'s calls early', () => {
    const router = fakeRouter()
    router.hold.submit('push /a')
    router.hold.submit('push /b')
    router.mount()
    router.appear()
    const stale = router.settling[0]!

    router.unmount()
    expect(stale.stopped).toBe(true)
    router.hold.submit('push /c')
    router.mount()
    stale.done()
    expect(router.ran).toEqual(['push /a'])

    router.appear()
    expect(router.ran).toEqual(['push /a', 'push /c'])
  })

  test('one that was swapped for another unnoticed is still a different navigator', () => {
    const router = fakeRouter()
    router.mount()
    router.hold.submit('push /old')
    router.mountQuietly()
    router.hold.look()
    expect(router.hold.held).toBe(0)
    expect(router.appearing.length).toBe(2)

    // The first navigator's screen "appearing" now means nothing; the second's opens the hold.
    router.appearing[0]!.done()
    router.hold.submit('push /new')
    expect(router.ran).toEqual([])
    router.appear()
    expect(router.ran).toEqual(['push /new'])
  })

  test('the first screen is waited for again after a remount', () => {
    const router = fakeRouter()
    router.mount()
    router.appear()
    router.unmount()
    router.mount()
    router.hold.submit('push /a')
    expect(router.ran).toEqual([])
    router.appear()
    expect(router.ran).toEqual(['push /a'])
  })
})

describe('whenRootAppeared', () => {
  afterEach(() => {
    jest.useRealTimers()
  })

  /** An app whose foreground state the test sets. */
  function app(active: boolean) {
    const listeners = new Set<() => void>()
    const state = { active: active }
    return {
      listeners: listeners,
      state: state,
      options: {
        frames: 2,
        timeoutMs: 3000,
        isActive: () => state.active,
        onActiveChange(listener: () => void) {
          listeners.add(listener)
          return () => {
            listeners.delete(listener)
          }
        },
      },
      setActive(next: boolean) {
        state.active = next
        for (const listener of [...listeners]) listener()
      },
    }
  }

  test('waits for two frames in the foreground', () => {
    jest.useFakeTimers()
    const foreground = app(true)
    let appeared = 0
    whenRootAppeared(foreground.options, () => {
      appeared += 1
    })
    expect(appeared).toBe(0)
    jest.advanceTimersByTime(16)
    expect(appeared).toBe(0)
    jest.advanceTimersByTime(16)
    expect(appeared).toBe(1)

    // Done: nothing is left listening, and the timeout does not call again.
    expect(foreground.listeners.size).toBe(0)
    jest.advanceTimersByTime(5000)
    expect(appeared).toBe(1)
  })

  test('frames that pass out of the foreground do not count', () => {
    jest.useFakeTimers()
    const launching = app(false)
    let appeared = 0
    whenRootAppeared(launching.options, () => {
      appeared += 1
    })
    jest.advanceTimersByTime(200)
    expect(appeared).toBe(0)

    // In the foreground now, and the two frames are still to come.
    launching.setActive(true)
    expect(appeared).toBe(0)
    jest.advanceTimersByTime(16)
    expect(appeared).toBe(0)
    jest.advanceTimersByTime(16)
    expect(appeared).toBe(1)
  })

  test('leaving the foreground starts the count again', () => {
    jest.useFakeTimers()
    const interrupted = app(true)
    let appeared = 0
    whenRootAppeared(interrupted.options, () => {
      appeared += 1
    })
    jest.advanceTimersByTime(16)

    // A permission prompt, say, after one frame.
    interrupted.setActive(false)
    jest.advanceTimersByTime(500)
    interrupted.setActive(true)
    jest.advanceTimersByTime(16)
    expect(appeared).toBe(0)
    jest.advanceTimersByTime(16)
    expect(appeared).toBe(1)
  })

  test('a frame that comes after the app left the foreground unannounced does not count', () => {
    jest.useFakeTimers()
    const quiet = app(true)
    let appeared = 0
    whenRootAppeared(quiet.options, () => {
      appeared += 1
    })
    jest.advanceTimersByTime(16)
    quiet.state.active = false
    jest.advanceTimersByTime(5000)
    expect(appeared).toBe(0)

    quiet.setActive(true)
    jest.advanceTimersByTime(32)
    expect(appeared).toBe(1)
  })

  test('out of the foreground it waits, however long', () => {
    jest.useFakeTimers()
    const background = app(false)
    let appeared = 0
    whenRootAppeared(background.options, () => {
      appeared += 1
    })
    jest.advanceTimersByTime(60000)
    expect(appeared).toBe(0)
    expect(background.listeners.size).toBe(1)

    // The timeout did not run down meanwhile: the frames are waited for from here.
    background.setActive(true)
    expect(appeared).toBe(0)
    jest.advanceTimersByTime(32)
    expect(appeared).toBe(1)
    expect(background.listeners.size).toBe(0)
  })

  test('in the foreground, gives up on frames that do not come after the timeout', () => {
    jest.useFakeTimers()
    const scope = globalThis as { requestAnimationFrame?: unknown; cancelAnimationFrame?: unknown }
    const before = { request: scope.requestAnimationFrame, cancel: scope.cancelAnimationFrame }
    // A host that takes the request and never draws.
    scope.requestAnimationFrame = () => 1
    scope.cancelAnimationFrame = () => {}
    try {
      const frozen = app(true)
      let appeared = 0
      whenRootAppeared(frozen.options, () => {
        appeared += 1
      })
      jest.advanceTimersByTime(2999)
      expect(appeared).toBe(0)
      jest.advanceTimersByTime(1)
      expect(appeared).toBe(1)
      expect(frozen.listeners.size).toBe(0)
    } finally {
      scope.requestAnimationFrame = before.request
      scope.cancelAnimationFrame = before.cancel
    }
  })

  test('the timeout does not end the wait when the app left the foreground with nothing said', () => {
    jest.useFakeTimers()
    const scope = globalThis as { requestAnimationFrame?: unknown; cancelAnimationFrame?: unknown }
    const before = { request: scope.requestAnimationFrame, cancel: scope.cancelAnimationFrame }
    // No frame comes, so only the timeout can end the wait.
    scope.requestAnimationFrame = () => 1
    scope.cancelAnimationFrame = () => {}
    try {
      const quiet = app(true)
      let appeared = 0
      whenRootAppeared(quiet.options, () => {
        appeared += 1
      })
      jest.advanceTimersByTime(1000)
      quiet.state.active = false
      jest.advanceTimersByTime(10000)
      expect(appeared).toBe(0)

      // Back in the foreground, it waits from the start.
      quiet.setActive(true)
      jest.advanceTimersByTime(2999)
      expect(appeared).toBe(0)
      jest.advanceTimersByTime(1)
      expect(appeared).toBe(1)
    } finally {
      scope.requestAnimationFrame = before.request
      scope.cancelAnimationFrame = before.cancel
    }
  })

  test('stopped, it never calls back', () => {
    jest.useFakeTimers()
    const launching = app(false)
    let appeared = 0
    const stop = whenRootAppeared(launching.options, () => {
      appeared += 1
    })
    stop()
    expect(launching.listeners.size).toBe(0)
    launching.setActive(true)
    jest.advanceTimersByTime(5000)
    expect(appeared).toBe(0)
  })
})
