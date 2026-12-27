/**
 * Live block renderers for the galleries.
 *
 * `id` → the block component with its default copy, keyed the same way
 * `previews.tsx` keys components. Every button shows a toast naming what was
 * pressed, so a stage never looks broken. Kept out of `client/blocks/registry.generated.ts`
 * for the same reason: the generated registry is serializable data a script can
 * read, and the JSX that renders a block is not.
 *
 * A static map rather than a dynamic import so the bundler sees every block and
 * `tsc` catches a renamed export. `PREVIEWS`-style factories, not elements, so
 * each call site mounts its own instance.
 */

import React from "react";
import type { StyleProp, ViewStyle } from "react-native";
import { notify } from "@mrmeg/expo-ui/state";

import { SignInFormBlock } from "@/client/blocks/sign-in-form/Block";
import { LanesToday } from "@/client/showcase/samplePool";

/**
 * The one prop every block shares. Blocks own their outer padding (they're
 * screen sections, not widgets), so a host that puts a block inside its own
 * padded card overrides it here rather than fighting it with negative margins.
 */
export interface BlockStageProps {
  style?: StyleProp<ViewStyle>;
}

export const BLOCK_STAGES: Record<string, (props: BlockStageProps) => React.ReactElement> = {
  "sign-in-form": (props) => (
    <SignInFormBlock
      visual={<LanesToday sessions={2} />}
      title="Sign in to book a lane"
      onSubmit={() => notify.info("You pressed Sign in")}
      {...props}
    />
  ),
};

/** A live instance of the block, or `null` when the id has no renderer. */
export function renderBlockStage(
  id: string,
  props: BlockStageProps = {},
): React.ReactElement | null {
  const stage = BLOCK_STAGES[id];
  return stage ? stage(props) : null;
}
