import { AppState } from "react-native";

/** From a permission's answer until the app is in front again. */
const RETURN_MS = 1_000;

export const isAway = () => AppState.currentState === "background";

/**
 * False when the app is not on the screen, where no microphone may open.
 * Android counts an app as gone while the system's permission question covers
 * it, and hands over the answer a moment before the app is back: that is
 * waited for.
 */
export function inForeground(): Promise<boolean> {
  if (!isAway()) return Promise.resolve(true);
  return new Promise((resolve) => {
    const done = (back: boolean) => {
      clearTimeout(timer);
      subscription.remove();
      resolve(back);
    };
    const timer = setTimeout(() => done(false), RETURN_MS);
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") done(true);
    });
  });
}
