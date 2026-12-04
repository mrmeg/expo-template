/**
 * `asChild` on Popover, Dialog and AlertDialog contents on native, document
 * scrolling off (the default). See `overlayAsChildSuite.tsx`.
 */
import "@/test/mockTheme";

import React from "react";

import { describeOverlayAsChild } from "./overlayAsChildSuite";

jest.mock("../../hooks/useReduceMotion", () => ({ useReducedMotion: () => true }));
// Portals render their children in place; everything else is the real primitive.
jest.mock("@rn-primitives/portal", () => ({
  Portal: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  PortalHost: () => null,
}));
jest.mock("@rn-primitives/popover", () => ({
  ...jest.requireActual("@rn-primitives/popover"),
  // The real Portal waits for the trigger's measured frame, which the test
  // renderer's `measure` never reports.
  Portal: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
jest.mock("react-native-screens", () => ({
  FullWindowOverlay: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

describeOverlayAsChild((element) => element);
