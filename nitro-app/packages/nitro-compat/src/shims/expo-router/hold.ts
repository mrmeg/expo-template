/**
 * Navigation calls made before the first screen is up, kept and run once it is.
 *
 * A call can come before there is anything to navigate: a notification tap that started the app,
 * a `Redirect` in the first screen, a link. Expo Router puts `push`, `navigate`, `replace`, `back`
 * and the `dismiss` calls in a queue and runs them in order once its navigator can take them.
 * This is that queue. A call waits here while no navigator is mounted, while the mounted one is
 * not ready for calls, and while its first screen is still appearing; then the held calls run in
 * the order they were made, each one once, and only with the app in the foreground. A call made
 * later, while the app is in the background (a link, a notification), waits for that too. A call
 * belongs to the navigator that was mounted when it was made: if that one goes away first, the call
 * goes with it.
 *
 * The second wait is for iOS. NitroUI 0.6.1's native stack hands every change of its screens to
 * UIKit as an animated transition once it is in a window (`HybridNavigationStack.swift`,
 * `updateControllers`), and UIKit does not start one while another is in progress. When a
 * transition ends, the stack counts the screens UIKit has, and reports any it asked for and does
 * not find as the user going back (`didShow`), so navigation removes the screen that was just
 * pushed. On a phone that is a push made as navigation became ready: the route stayed on the
 * first screen and the window was left blank. The first screen appearing is such a transition and
 * so is each push, so held calls are also kept apart by the time the native stack needs (`run`
 * returns it). Android's stack applies each change at once (`commitNow`) and reports only Back.
 *
 * Nothing here imports navigation: `HoldHost` is everything it needs, so it runs in a test.
 */

export interface HoldHost<Call> {
  /** The navigator that is mounted, ready for calls or not, or null. Each mount is a different object. */
  navigator(): object | null
  /** Whether the mounted navigator can take a call now. It can stop being so and stay mounted. */
  ready(): boolean
  /** Whether the app is in the foreground now. A call is run only there. */
  active(): boolean
  /** Calls `done` once the app is in the foreground. Returns what stops the wait. */
  whenActive(done: () => void): () => void
  /**
   * Runs one call. Returns how long the native stack then needs before the next one, in
   * milliseconds: 0 when the call moved nothing on it.
   */
  run(call: Call): number
  /** Calls `done` once the navigator's first screen has appeared. Returns what stops the wait. */
  whenAppeared(done: () => void): () => void
  /** Calls `done` after `ms`. Returns what stops the wait. */
  wait(ms: number, done: () => void): () => void
  /** A held call threw. The calls after it still run. */
  failed(call: Call, error: unknown): void
}

export interface NavigationHold<Call> {
  /**
   * Runs the call now, or holds it until the first screen is up, the app is in the foreground and
   * the calls held before it have run.
   */
  submit(call: Call): void
  /** Notes a navigator that mounted, became ready or went away, instead of waiting for the next call to notice. */
  look(): void
  /** How many calls are held. */
  readonly held: number
}

export function createNavigationHold<Call>(host: HoldHost<Call>): NavigationHold<Call> {
  let navigator: object | null = null
  /** The navigator is ready, and the wait for its first screen has begun. */
  let appearing = false
  /** The navigator's first screen has appeared. */
  let appeared = false
  /** The held calls are running. A call made meanwhile joins the end, so the order stays. */
  let replaying = false
  let held: Call[] = []
  /** Counts first screens to wait for. A wait that ends for an earlier one does nothing. */
  let mount = 0
  let stopAppearing: (() => void) | undefined
  /** Stops the wait between two held calls: for the native stack to settle, or for the foreground. */
  let stopWaiting: (() => void) | undefined

  /** Whatever was being waited for no longer counts: the next first screen is waited for from the start. */
  function startOver(): void {
    stopAppearing?.()
    stopWaiting?.()
    stopAppearing = undefined
    stopWaiting = undefined
    mount += 1
    appearing = false
    appeared = false
    replaying = false
  }

  function look(): void {
    const current = host.navigator()
    if (current !== navigator) {
      // A call held for a navigator belongs to it, whether or not it was ready when the call was
      // made. Once that navigator is gone the call is dropped, not run on whichever mounts next.
      // A call made while none was mounted waits for the first.
      if (navigator !== null) held = []
      startOver()
      navigator = current
    }
    if (navigator === null || !host.ready()) {
      // Its navigators went and it stayed mounted: it has a first screen to show again. The calls
      // held for it are still its own, and wait for that.
      if (appearing) startOver()
      return
    }
    if (appearing) return
    appearing = true
    const mine = mount
    stopAppearing = host.whenAppeared(() => {
      if (mount !== mine || appeared) return
      look()
      if (mount !== mine) return
      appeared = true
      replaying = true
      runNext(mine)
    })
  }

  /** `runNext` for a wait to call when it ends, once however often the wait says so. */
  function next(mine: number): () => void {
    let done = false
    return () => {
      if (done) return
      done = true
      runNext(mine)
    }
  }

  function runNext(mine: number): void {
    // Whatever was waited for is over.
    if (mount === mine) stopWaiting = undefined
    for (;;) {
      if (mount !== mine) return
      look()
      if (mount !== mine) return
      if (held.length === 0) {
        replaying = false
        return
      }
      if (!host.active()) {
        // The app left the foreground part way. The rest wait for it to be back, in their order.
        stopWaiting = host.whenActive(next(mine))
        return
      }
      const call = held.shift() as Call
      let settle = 0
      try {
        settle = host.run(call)
      } catch (error) {
        host.failed(call, error)
      }
      if (mount !== mine) return
      if (settle > 0) {
        // Also after the last one: a call made while it settles waits its turn here.
        stopWaiting = host.wait(settle, next(mine))
        return
      }
    }
  }

  return {
    submit(call) {
      look()
      if (appeared && !replaying && host.active()) {
        host.run(call)
        return
      }
      held.push(call)
      if (appeared && !replaying) {
        // Out of the foreground, with nothing running: this waits for the app to be back.
        replaying = true
        runNext(mount)
      }
    },
    look: look,
    get held() {
      return held.length
    },
  }
}

/** A frame, where the host draws them; otherwise about the length of one. */
function nextFrame(done: () => void): () => void {
  if (typeof requestAnimationFrame === 'function' && typeof cancelAnimationFrame === 'function') {
    const request = requestAnimationFrame(done)
    return () => cancelAnimationFrame(request)
  }
  const timer = setTimeout(done, 16)
  return () => clearTimeout(timer)
}

export interface AppearOptions {
  /** Frames to let pass, one after another, with the app in the foreground. */
  frames: number
  /** The longest to wait for those frames once the app is in the foreground, in milliseconds. */
  timeoutMs: number
  /** Whether the app is in the foreground now. */
  isActive(): boolean
  /** Calls back when that may have changed. Returns what removes the listener. */
  onActiveChange(listener: () => void): () => void
}

/**
 * `HoldHost.whenAppeared` for a navigator that has just said it is ready: `done` is called once
 * `frames` frames have passed in a row with the app in the foreground, or after `timeoutMs` in the
 * foreground if the frames do not come. Out of the foreground it waits, however long: a frame
 * there shows nothing, and neither platform's stack should be changed where it cannot be seen
 * (Android refuses a change to its fragments once the activity has saved its state). Leaving the
 * foreground starts both the count and the timeout again.
 *
 * Nothing reports that a native screen has appeared. The native stack is attached in the commit
 * that makes the navigator ready, shows its first screen in the layout pass that follows, and
 * hears that the screen appeared after that frame is committed. A frame callback comes later than
 * all three, and the second is the margin.
 */
export function whenRootAppeared(options: AppearOptions, done: () => void): () => void {
  let over = false
  let active = false
  let frames = 0
  let stopFrame: (() => void) | undefined
  let stopListening: (() => void) | undefined
  let timeout: ReturnType<typeof setTimeout> | undefined
  const pause = () => {
    active = false
    frames = 0
    clearTimeout(timeout)
    timeout = undefined
    stopFrame?.()
    stopFrame = undefined
  }
  const stop = () => {
    over = true
    pause()
    stopListening?.()
  }
  const finish = () => {
    if (over) return
    stop()
    done()
  }
  const frame = () => {
    stopFrame = undefined
    // The app left the foreground and nothing said so: this frame does not count.
    if (!options.isActive()) {
      pause()
      return
    }
    frames += 1
    if (frames >= options.frames) finish()
    else stopFrame = nextFrame(frame)
  }
  const begin = () => {
    active = true
    frames = 0
    timeout = setTimeout(() => {
      // As with a frame: the app may have left the foreground with nothing said.
      if (options.isActive()) finish()
      else pause()
    }, options.timeoutMs)
    stopFrame = nextFrame(frame)
  }
  const look = () => {
    if (over) return
    const now = options.isActive()
    if (now === active) return
    if (now) begin()
    else pause()
  }
  stopListening = options.onActiveChange(look)
  look()
  return stop
}
