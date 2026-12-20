import { expect, test } from 'bun:test'
import { GRACE, runAuthSession, type AuthSessionPorts, type AuthSessionResult } from '../src/rn/authSession'

const RETURN = 'templatenitro://billing/return'

/** The platform, by hand: the test sends the links and app states the app would hear. */
function platform(open: () => Promise<unknown> = () => Promise.resolve()) {
  const links = new Set<(url: string) => void>()
  const states = new Set<(state: string) => void>()
  const opened: string[] = []
  const ports: AuthSessionPorts = {
    open(url) {
      opened.push(url)
      return open()
    },
    onLink(handler) {
      links.add(handler)
      return () => links.delete(handler)
    },
    onAppState(handler) {
      states.add(handler)
      return () => states.delete(handler)
    },
  }
  return {
    ports: ports,
    opened: opened,
    link: (url: string) => [...links].forEach(handler => handler(url)),
    state: (...names: string[]) => names.forEach(name => [...states].forEach(handler => handler(name))),
    listening: () => links.size + states.size,
  }
}

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

/** The result so far, without waiting for one. */
function watch(session: Promise<AuthSessionResult>): { result: AuthSessionResult | undefined } {
  const seen: { result: AuthSessionResult | undefined } = { result: undefined }
  void session.then(result => {
    seen.result = result
  })
  return seen
}

test('the return link ends the hand-off with its URL', async () => {
  const app = platform()
  const session = runAuthSession(app.ports, 'https://pay.example/checkout', RETURN)
  expect(app.opened).toEqual(['https://pay.example/checkout'])
  app.state('inactive', 'background')
  app.link(`${RETURN}?status=success`)
  expect(await session).toEqual({ type: 'success', url: `${RETURN}?status=success` })
  expect(app.listening()).toBe(0)
})

test('the link may arrive after the app is active again', async () => {
  const app = platform()
  const session = runAuthSession(app.ports, 'https://pay.example/checkout', RETURN)
  app.state('inactive', 'background', 'inactive', 'active')
  await wait(GRACE / 4)
  app.link(`${RETURN}?status=cancelled`)
  expect(await session).toEqual({ type: 'success', url: `${RETURN}?status=cancelled` })
  await wait(GRACE)
  expect(app.listening()).toBe(0)
})

test('the scheme of the return link is matched without regard to case', async () => {
  const app = platform()
  const session = runAuthSession(app.ports, 'https://pay.example/checkout', RETURN)
  app.link('TemplateNitro://billing/return?status=success')
  expect((await session).type).toBe('success')
})

test('another link does not end it', async () => {
  const app = platform()
  const seen = watch(runAuthSession(app.ports, 'https://pay.example/checkout', RETURN))
  app.state('inactive', 'background')
  app.link('templatenitro://components/Dialog')
  await wait(20)
  expect(seen.result).toBeUndefined()
  expect(app.listening()).toBe(2)
})

test('coming back without a link dismisses it, after the grace', async () => {
  const app = platform()
  const seen = watch(runAuthSession(app.ports, 'https://pay.example/checkout', RETURN))
  app.state('inactive', 'background', 'inactive', 'active')
  await wait(GRACE / 2)
  expect(seen.result).toBeUndefined()
  await wait(GRACE)
  expect(seen.result).toEqual({ type: 'dismiss' })
  expect(app.listening()).toBe(0)
})

test('turning active before the browser opened dismisses nothing', async () => {
  const app = platform()
  const seen = watch(runAuthSession(app.ports, 'https://pay.example/checkout', RETURN))
  app.state('inactive', 'active')
  await wait(GRACE + 100)
  expect(seen.result).toBeUndefined()
})

test('going back to the browser within the grace keeps the hand-off open', async () => {
  const app = platform()
  const seen = watch(runAuthSession(app.ports, 'https://pay.example/checkout', RETURN))
  app.state('background', 'active')
  await wait(GRACE / 4)
  app.state('inactive', 'background')
  await wait(GRACE + 100)
  expect(seen.result).toBeUndefined()
  app.link(RETURN)
  await wait(0)
  expect(seen.result).toEqual({ type: 'success', url: RETURN })
})

test('a browser that does not open cancels it', async () => {
  const app = platform(() => Promise.reject(new Error('no handler')))
  expect(await runAuthSession(app.ports, 'https://pay.example/checkout', RETURN)).toEqual({ type: 'cancel' })
  expect(app.listening()).toBe(0)
})

test('with no return link named, any link ends it', async () => {
  const app = platform()
  const session = runAuthSession(app.ports, 'https://pay.example/checkout')
  app.link('templatenitro://anything')
  expect(await session).toEqual({ type: 'success', url: 'templatenitro://anything' })
})
