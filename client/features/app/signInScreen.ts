/**
 * The sign-in screen as a chunk of its own, for `AuthGate` and `entry.web.js`.
 *
 * On web the form can be in the server's HTML. If React meets it before the
 * chunk is there, the first update above it (the safe area, the theme) makes
 * React throw that HTML away: the form turns into a spinner and back, and an
 * email already in the field is gone. So the web entry waits for
 * `loadSignInScreen` on such a page, and the screen then renders in the first
 * pass: a promise, even a settled one, would come a moment too late.
 */
import { lazy, type ComponentType } from "react";

/** A `lazy` component that needs no pass of its own once `load` has finished. Exported for its test. */
export function preloadable<Props>(request: () => Promise<ComponentType<Props>>) {
  type Loaded = { default: ComponentType<Props> };
  let loaded: Loaded | undefined;
  const load = async () => (loaded = { default: await request() });
  /** `lazy` reads its result straight after calling `then`, so an answer given at once is used at once. */
  const atOnce = { then: (use: (screen: Loaded) => void) => use(loaded!) } as unknown as Promise<Loaded>;
  return { load, Screen: lazy(() => (loaded ? atOnce : load())) };
}

export const { load: loadSignInScreen, Screen: SignInScreen } = preloadable(
  async () => (await import("@/client/features/auth/components")).AuthScreen,
);
