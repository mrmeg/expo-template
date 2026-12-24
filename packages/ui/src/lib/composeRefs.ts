import type { Ref, RefCallback } from "react";

/**
 * One ref callback that feeds every ref given — object refs (`.current`) and
 * callback refs alike, `null`/`undefined` skipped. For a component that needs
 * the host node itself (e.g. to set a DOM attribute) while its consumer, or an
 * `asChild` slot, also passes a `ref`. A cleanup a callback ref returns runs on
 * detach, in place of the call with `null`, as React does it.
 */
export function composeRefs<T>(...refs: Array<Ref<T> | undefined>): RefCallback<T> {
  const set = (ref: Ref<T>, node: T | null) => {
    if (typeof ref === "function") return ref(node);
    (ref as { current: T | null }).current = node;
  };
  return (node: T | null) => {
    const given = refs.filter((ref) => !!ref) as Ref<T>[];
    const cleanups = given.map((ref) => set(ref, node));
    if (!cleanups.some((cleanup) => typeof cleanup === "function")) return;
    return () => {
      given.forEach((ref, index) => {
        const cleanup = cleanups[index];
        if (typeof cleanup === "function") cleanup();
        else set(ref, null);
      });
    };
  };
}
