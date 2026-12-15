import type { ReactNode } from "react";

/** Native twin of `WebPortal.tsx`: always renders inline and never imports `react-dom`. */
export function WebPortal({
  children,
}: {
  container?: unknown;
  children: ReactNode;
}): ReactNode {
  return children;
}
