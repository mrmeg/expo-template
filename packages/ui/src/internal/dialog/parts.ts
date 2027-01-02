import * as React from "react";

/** The pieces of a dialog the card knows by name when they are its direct children. */
export type DialogPart = "header" | "title" | "description" | "footer" | "action" | "cancel";

/** Says which piece a child is, if it is one. */
export type PartOf = (node: React.ReactNode) => DialogPart | undefined;

/** Made from the pieces themselves, so that no module registers anything as it loads. */
export function createPartOf(pieces: readonly (readonly [component: unknown, part: DialogPart])[]): PartOf {
  const parts = new Map(pieces);
  return (node) => (React.isValidElement(node) ? parts.get(node.type) : undefined);
}

/**
 * The children as one list, fragments opened, each with a key that stays the
 * same wherever the list is drawn: moving a child does not remount it.
 */
export function flattenChildren(children: React.ReactNode, prefix = ""): React.ReactNode[] {
  return React.Children.toArray(children).flatMap((child) => {
    if (!React.isValidElement<{ children?: React.ReactNode }>(child)) return [child];
    const key = `${prefix}${child.key}`;
    if (child.type === React.Fragment) return flattenChildren(child.props.children, `${key}/`);
    return [prefix ? React.cloneElement(child, { key }) : child];
  });
}
