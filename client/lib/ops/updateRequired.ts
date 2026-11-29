/**
 * Whether the server refused this app version (`update_required`): the
 * operations client (`./client.ts`) sets it from `onUpdateRequired`, and
 * `client/features/app/UpdateRequiredGate.tsx` covers the app while it is set.
 *
 * Kept apart from the client and importing nothing, so the root layout can
 * subscribe without pulling `@mrmeg/ops/client` and zod into the eager bundle.
 */
type Listener = () => void;

let required = false;
const listeners = new Set<Listener>();

export function isUpdateRequired(): boolean {
  return required;
}

/** Called once by the operations client, the first time a call is refused `update_required`. */
export function notifyUpdateRequired(): void {
  if (required) return;
  required = true;
  for (const listener of listeners) listener();
}

/** For `useSyncExternalStore`. */
export function subscribeUpdateRequired(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Tests only. */
export function resetUpdateRequired(): void {
  required = false;
  listeners.clear();
}
