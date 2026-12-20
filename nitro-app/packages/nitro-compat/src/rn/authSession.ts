/**
 * A browser hand-off that ends when the person is back in the app.
 *
 * The page opens in the system browser, so the app goes to the background. The hand-off succeeds when a
 * link that starts with `redirectUrl` opens the app, and is dismissed when the app is active again with no
 * such link. A return link reaches the app just before or just after it turns active, so a return without
 * one is reported only after `GRACE` milliseconds.
 */
export type AuthSessionResult = { type: 'success'; url: string } | { type: 'dismiss' } | { type: 'cancel' }

/** What the hand-off needs from the app, so a test can stand in for the platform. */
export interface AuthSessionPorts {
  open(url: string): Promise<unknown>
  /** Each returns the function that stops listening. */
  onLink(handler: (url: string) => void): () => void
  onAppState(handler: (state: string) => void): () => void
}

export const GRACE = 800

export function runAuthSession(ports: AuthSessionPorts, url: string, redirectUrl?: string): Promise<AuthSessionResult> {
  return new Promise(resolve => {
    const prefix = redirectUrl?.toLowerCase()
    let left = false
    let settled = false
    let timer: ReturnType<typeof setTimeout> | undefined
    let stopLinks = () => {}
    let stopState = () => {}
    const finish = (result: AuthSessionResult) => {
      if (settled) return
      settled = true
      stopLinks()
      stopState()
      if (timer !== undefined) clearTimeout(timer)
      resolve(result)
    }
    stopLinks = ports.onLink(link => {
      if (prefix === undefined || link.toLowerCase().startsWith(prefix)) finish({ type: 'success', url: link })
    })
    stopState = ports.onAppState(state => {
      if (state === 'background') {
        left = true
        // Back to the browser before the grace ran out: still in the hand-off.
        if (timer !== undefined) clearTimeout(timer)
        timer = undefined
      } else if (state === 'active' && left && timer === undefined) {
        timer = setTimeout(() => finish({ type: 'dismiss' }), GRACE)
      }
    })
    // The browser never opened, so no return will end the hand-off.
    ports.open(url).catch(() => finish({ type: 'cancel' }))
  })
}
