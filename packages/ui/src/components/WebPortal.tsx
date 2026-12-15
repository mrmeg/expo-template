import type { ReactNode } from "react";
import { createPortal } from "react-dom";

/**
 * Web-only portal helper for `Notification`. Kept behind a `.native` twin so
 * `react-dom` is never imported on iOS or Android.
 */
export function WebPortal({
  container,
  children,
}: {
  container: Element | null;
  children: ReactNode;
}): ReactNode {
  if (!container) return children;
  return createPortal(children, container);
}
