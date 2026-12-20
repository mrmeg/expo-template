/**
 * The text inputs on screen, so the one with focus can be found.
 *
 * NitroUI 0.6.1 reports no focus change and has no "current first responder", so each input
 * registers itself and the question is put to every one of them. Ask on an event (the keyboard
 * moved, a key was pressed), not on every frame.
 */
import type { TextInputRef } from 'nitro-ui-renderer'

type Holder = { readonly current: TextInputRef | null }

const inputs = new Set<Holder>()

/** Call when an input mounts; the function returned takes it out again. */
export function trackInput(holder: Holder): () => void {
  inputs.add(holder)
  return () => {
    inputs.delete(holder)
  }
}

/** The input that has focus, or null. */
export function focusedInput(): TextInputRef | null {
  for (const holder of inputs) {
    const input = holder.current
    if (input !== null && input.isFocused) return input
  }
  return null
}
