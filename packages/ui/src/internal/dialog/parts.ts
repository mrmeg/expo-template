import * as React from "react";

/** The pieces of a dialog the card knows by name when they are its direct children. */
export type DialogPart = "header" | "title" | "description" | "footer" | "action" | "cancel";

const parts = new WeakMap<object, DialogPart>();

/** Names a component as one of the dialog's pieces. */
export function definePart(component: unknown, part: DialogPart): void {
  parts.set(component as object, part);
}

export function partOf(node: React.ReactNode): DialogPart | undefined {
  return React.isValidElement(node) && typeof node.type !== "string"
    ? parts.get(node.type as unknown as object)
    : undefined;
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
