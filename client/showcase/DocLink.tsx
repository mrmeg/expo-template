import { Link, type Href } from "expo-router";

import { Button } from "@mrmeg/expo-ui/components/Button";

const REPO = "https://github.com/mrmeg/expo-template";

/** A link to a file or folder of this repository, in a new tab on web. */
export function DocLink({ label, path, testID }: { label: string; path: string; testID?: string }) {
  const view = /\.\w+(#|$)/.test(path) ? "blob" : "tree"; // GitHub's names for a file and a folder
  return (
    <Link href={`${REPO}/${view}/main/${path}` as Href} target="_blank" asChild>
      <Button preset="link" minTouchTarget accessibilityRole="link" text={label} testID={testID} />
    </Link>
  );
}
