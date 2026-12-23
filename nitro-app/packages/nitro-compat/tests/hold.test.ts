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
  const host: HoldHost<string> = {
    navigator: () => mounted,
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
    /** Mounts a navigator and tells the hold, as the container's `ready` event does. */
    mount() {
      mounted = {}
      hold.look()
    },
    /** Mounts or unmounts without telling the hold: it finds out at its next look. */
    mountQuietly() {
      mounted = {}
    },
    unmount() {
      mounted = null
      hold.look()
    },
    unmountQuietly() {
      mounted = null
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

  test('waits for the app to come to the foreground', () => {
    jest.useFakeTimers()
    const launching = app(false)
    let appeared = 0
    whenRootAppeared(launching.options, () => {
      appeared += 1
    })
    jest.advanceTimersByTime(200)
    expect(appeared).toBe(0)

    launching.setActive(true)
    expect(appeared).toBe(1)
  })

  test('the foreground alone is not enough: the frames still have to pass', () => {
    jest.useFakeTimers()
    const launching = app(false)
    let appeared = 0
    whenRootAppeared(launching.options, () => {
      appeared += 1
    })
    launching.setActive(true)
    expect(appeared).toBe(0)
    jest.advanceTimersByTime(32)
    expect(appeared).toBe(1)
  })

  test('gives up waiting after the timeout, so a call is not held for good', () => {
    jest.useFakeTimers()
    const background = app(false)
    let appeared = 0
    whenRootAppeared(background.options, () => {
      appeared += 1
    })
    jest.advanceTimersByTime(2999)
    expect(appeared).toBe(0)
    jest.advanceTimersByTime(1)
    expect(appeared).toBe(1)
    expect(background.listeners.size).toBe(0)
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
