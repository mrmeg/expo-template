import { createContext, use, type RefObject } from "react";
import type { DrawerProps, DrawerVariant } from "../../components/Drawer";

// From the public props: public declarations must not name a type from `internal/`.
type DrawerSide = NonNullable<DrawerProps["side"]>;

export interface DrawerContextValue {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  toggle: () => void;
  /** The `Drawer.Trigger` view, for a screen reader to come back to. Native only. */
  triggerRef: RefObject<unknown>;
  /** The app's own view for the focus to come back to, in place of the trigger. */
  returnFocusRef: RefObject<unknown> | undefined;
  side: DrawerSide;
  width: number;
  closeOnBackdropPress: boolean;
  // Rail mode
  variant: DrawerVariant;
  expanded: boolean;
  setExpanded: (expanded: boolean) => void;
  toggleExpanded: () => void;
  collapsedWidth: number;
  expandedWidth: number;
  expandOnHover: boolean;
}

// ============================================================================
// Context
// ============================================================================

export const DrawerContext = createContext<DrawerContextValue | null>(null);

export function useDrawerContext() {
  const context = use(DrawerContext);
  if (!context) {
    throw new Error("Drawer components must be used within a Drawer");
  }
  return context;
}
