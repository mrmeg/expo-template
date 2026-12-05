/**
 * `asChild` on Popover, Dialog and AlertDialog contents on web with document
 * scrolling on. See `overlayAsChildSuite.tsx`.
 */
import "./forceWebPlatform";
import "@/test/mockTheme";

import React from "react";

import { WebDocumentScrollContext } from "../../state/webDocumentScroll";
import { describeOverlayAsChild } from "./overlayAsChildSuite";

jest.mock("../../lib/webDocumentScroll", () => ({
  ...jest.requireActual("../../lib/webDocumentScroll"),
  useWebDocumentScrollLock: () => {},
}));
jest.mock("../../hooks/useReduceMotion", () => ({ useReducedMotion: () => true }));
jest.mock("../../hooks/useDimensions", () => ({ useDimensions: () => ({ width: 1024, height: 768 }) }));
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

describeOverlayAsChild((element) => (
  <WebDocumentScrollContext.Provider value>{element}</WebDocumentScrollContext.Provider>
));
