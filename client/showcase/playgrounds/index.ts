/**
 * Every component playground, keyed by registry id.
 *
 * Partial on purpose: a component with no entry shows its examples and its
 * preview on the stage instead, so adding to the registry never breaks a page.
 * `client/showcase/__tests__/playgrounds.test.tsx` renders each one and checks
 * its id is in the registry.
 */
import type { AnyPlayground } from "../playground";
import { ACTION_PLAYGROUNDS } from "./actions";
import { DISPLAY_PLAYGROUNDS } from "./display";
import { INPUT_PLAYGROUNDS } from "./inputs";

export const PLAYGROUNDS: Record<string, AnyPlayground> = {
  ...ACTION_PLAYGROUNDS,
  ...INPUT_PLAYGROUNDS,
  ...DISPLAY_PLAYGROUNDS,
};

/** The playground for a component, or `null` when it has none. */
export function getPlayground(id: string): AnyPlayground | null {
  return PLAYGROUNDS[id] ?? null;
}
