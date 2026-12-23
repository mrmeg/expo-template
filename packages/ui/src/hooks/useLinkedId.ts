import { useCallback, useId, useLayoutEffect, useMemo, useState } from "react";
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

/** The two elements of a pair: the one that opens, and what it opens. */
export type LinkHalf = "trigger" | "panel";

/** The id and link attributes a caller may pass to either half. */
export interface LinkAttributes {
  id?: string;
  "aria-controls"?: string;
  "aria-labelledby"?: string;
}

/**
 * Which halves of a root's pairs are in the document, and the ids their
 * callers gave them. One per root (`useLinkRegistry`); a root with several
 * pairs (`Tabs`) keys them by value.
 *
 * It answers the two questions an id alone cannot. Is there an element to
 * point at? A selected tab can have no `TabsContent` yet, and an
 * `aria-controls` naming nothing is worse than none. And which id is that
 * element's? A caller's own `id` on either half wins over the kit's, and the
 * other half's link has to name it.
 */
export interface LinkRegistry {
  /**
   * `"trigger:<key>"` and `"panel:<key>"` for each half in the document: the
   * id its caller gave it, or `null` when it carries the kit's.
   */
  readonly present: Readonly<Record<string, string | null>>;
  /** Called from a layout effect of the half; returns its undo. */
  readonly register: (half: LinkHalf, key: string, ownId: string | undefined) => () => void;
  /**
   * Server render only (`null` in a browser): the triggers rendered so far in
   * this pass, with the id each caller gave. Effects never run on the server,
   * so this is all a panel there can know of its trigger.
   */
  readonly renderedTriggers: Map<string, string | undefined> | null;
}

const NONE_PRESENT: Readonly<Record<string, string | null>> = {};

export function useLinkRegistry(): LinkRegistry {
  const [present, setPresent] = useState(NONE_PRESENT);
  const [renderedTriggers] = useState(() =>
    typeof document === "undefined" ? new Map<string, string | undefined>() : null,
  );
  const register = useCallback((half: LinkHalf, key: string, ownId: string | undefined) => {
    const slot = `${half}:${key}`;
    const id = ownId ?? null;
    setPresent((now) => (slot in now && now[slot] === id ? now : { ...now, [slot]: id }));
    return () => {
      setPresent((now) => {
        if (!(slot in now)) return now;
        const next = { ...now };
        delete next[slot];
        return next;
      });
    };
  }, []);
  return useMemo(() => ({ present, register, renderedTriggers }), [present, register, renderedTriggers]);
}

/** Not in the hook's body: the registry is the caller's, and a hook does not write to its arguments. */
function noteRenderedTrigger(registry: LinkRegistry, key: string, ownId: string | undefined) {
  registry.renderedTriggers?.set(key, ownId);
}

/**
 * Tell `registry` that this half is in the document, with the id its caller
 * gave it. Call it from the component that renders the element, or render
 * `LinkedHalf` inside an element that is not always there. No registry (native,
 * or no kit root): nothing happens.
 */
export function useLinkedHalf(
  registry: LinkRegistry | null | undefined,
  half: LinkHalf,
  key: string,
  ownId: string | undefined,
) {
  const register = registry?.register;
  useLayoutEffect(() => register?.(half, key, ownId), [register, half, key, ownId]);
  if (registry && half === "trigger") noteRenderedTrigger(registry, key, ownId);
}

/**
 * `useLinkedHalf` as a child: it is in the document exactly while the element
 * it is rendered inside is. Renders nothing.
 */
export function LinkedHalf({
  registry,
  half,
  linkKey,
  ownId,
}: {
  registry: LinkRegistry | null | undefined;
  half: LinkHalf;
  linkKey: string;
  ownId: string | undefined;
}) {
  useLinkedHalf(registry, half, linkKey, ownId);
  return null;
}

/**
 * What a trigger's `aria-controls` names by default: its panel's own id, else
 * the kit's `kitPanelId`. `undefined` while no panel for `key` is in the
 * document, which is every server render and every first client render: a
 * panel says it is there from a layout effect.
 */
export function controlledId(
  registry: LinkRegistry,
  key: string,
  kitPanelId: string | undefined,
): string | undefined {
  const slot = `panel:${key}`;
  return slot in registry.present ? (registry.present[slot] ?? kitPanelId) : undefined;
}

/**
 * What a panel's `aria-labelledby` names by default: its trigger's own id,
 * else the kit's `kitTriggerId`. `undefined` while no trigger for `key` is
 * known: in a browser until the trigger has mounted, on the server unless the
 * trigger was rendered before the panel.
 */
export function labellingId(
  registry: LinkRegistry,
  key: string,
  kitTriggerId: string | undefined,
): string | undefined {
  const slot = `trigger:${key}`;
  if (slot in registry.present) return registry.present[slot] ?? kitTriggerId;
  if (registry.renderedTriggers?.has(key)) return registry.renderedTriggers.get(key) ?? kitTriggerId;
  return undefined;
}
