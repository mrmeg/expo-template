/**
 * Starts the session in the browser: registers the bearer-token source every
 * `/api` request reads, then asks the provider who is signed in. The auth
 * store, the provider selection and the Cognito client are the Expo app's
 * (`client/features/auth`), unchanged.
 *
 * The server never runs this. A page is drawn signed out, or in its
 * session-neutral state, and the session is read after hydration, as on the
 * Expo web build: the token lives in the browser, not in a cookie.
 */
import { getAuthProvider } from '@/client/features/auth/provider'
import { registerApiTokenGetter } from '@/client/features/auth/provider/apiTokenGetter'
import { initAuth, useAuthStore } from '@/client/features/auth/stores/authStore'

let started = false

export function startAuth(): void {
  if (started) return
  started = true
  registerApiTokenGetter()
  if (getAuthProvider() === null) return
  void (async () => {
    try {
      await initAuth()
    } catch (error) {
      if (__DEV__) console.warn('Auth bootstrap failed; continuing signed out:', error)
    }
    await useAuthStore.getState().initialize({ force: true })
  })()
}
