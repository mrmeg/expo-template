import {
  Children,
  cloneElement,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from "react";

/**
 * Splits the framework's head nodes for `app/+html.tsx`.
 *
 * - The react-native-stylesheet snapshot is dropped. It is captured BEFORE route
 *   modules load, so it misses every rule registered at route-module scope, and
 *   SsrStyleFlush already emits the complete sheet as a hoisted style resource.
 *   Keeping both is worse than redundant: React hoists the flush ABOVE this
 *   snapshot, and the snapshot's later-in-cascade base rules override the
 *   flush's atomic rules at equal specificity until the client sheet takes over.
 *   This also keeps the id unique: `+html.tsx` renders an empty
 *   `<style id="react-native-stylesheet">` for react-native-web to adopt, and
 *   it finds that by id.
 * - A route's metadata (its `generateMetadata`) is marked `data-rh`. That is how
 *   the browser's `<Head>` knows the tags are its own: it replaces marked tags
 *   and adds beside unmarked ones, which would leave two descriptions.
 */
export function prepareHeadNodes(headNodes: ReactNode): {
  nodes: ReactNode[];
  hasRouteMetadata: boolean;
} {
  let hasRouteMetadata = false;
  const nodes = Children.toArray(headNodes).flatMap((node): ReactNode[] => {
    if (!isValidElement(node)) return [node];
    const element = node as ReactElement<{ id?: string; "data-rh"?: string }>;
    if (element.type === "style" && element.props.id === "react-native-stylesheet") return [];
    // Expo Router keys these `metadata-title` and `metadata-<tag>-<index>`.
    if (!element.key?.includes("$metadata-")) return [element];
    hasRouteMetadata = true;
    return [cloneElement(element, { "data-rh": "true" })];
  });
  return { nodes, hasRouteMetadata };
}
