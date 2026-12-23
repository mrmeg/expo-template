import { useId } from "react";
import { Platform } from "react-native";
import { useHydrated } from "./useHydrated";

/**
 * An id for two elements that name each other on web (`id` on one,
 * `aria-controls` or `aria-labelledby` on the other) when the pair has to be
 * in the server HTML: a trigger and the panel it opens.
 *
 * Under Expo Router `useId()` gives the server and the hydrating client
 * different values (see `useHydrated`), and React keeps the server's
 * attributes on the nodes it hydrates. An id rendered on both sides leaves the
 * page holding the server's value while React holds the client's, so the first
 * element mounted afterwards (a panel that opens) is written with the
 * client's and its trigger still points at the server's.
 *
 * This returns the id on the server, `undefined` through the hydration pass,
 * and the id again from the first client render on. The server HTML carries a
 * matching pair, hydration leaves those attributes as they are, and the next
 * render writes the client's value to every element that uses it in one
 * commit. Give those elements `suppressHydrationWarning`: the attribute
 * missing from the hydration pass is deliberate.
 *
 * Where the server HTML can do without the link, `useHydrated` alone (no id
 * until hydrated) is simpler. Native never hydrates and always gets the id.
 */
export function useLinkedId(): string | undefined {
  const id = useId();
  const hydrated = useHydrated();
  // Read per call, not at module load: the server and the browser can share
  // one module graph in a test.
  if (Platform.OS !== "web" || typeof document === "undefined") return id;
  return hydrated ? id : undefined;
}

/**
 * `value` as part of an id: an IDREF list is split on spaces, so a value with
 * one would break `aria-controls`. Every character outside `A-Z a-z 0-9 -`
 * becomes its code point between underscores, so two different values never
 * share a token.
 */
export function idToken(value: string): string {
  return value.replace(/[^A-Za-z0-9-]/g, (char) => `_${char.codePointAt(0)!.toString(36)}_`);
}
