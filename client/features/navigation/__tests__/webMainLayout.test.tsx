/**
 * The web layout and its shell must agree on when the sidebar is docked: if
 * they do not, header titles are measured against the wrong width and a
 * gallery shows two headers or none.
 */
import React from "react";
import { Platform } from "react-native";
import { render, screen } from "@testing-library/react-native";
import { SCREEN_SIZES } from "@mrmeg/expo-ui/hooks";

const mockViewport = { width: 1280 };
const mockRouter = { focused: true };
const mockStack: {
  layoutWidth?: number;
  screens: Record<string, { headerShown?: boolean } | undefined>;
} = { screens: {} };

jest.mock("@mrmeg/expo-ui/hooks", () => {
  const actual = jest.requireActual("@mrmeg/expo-ui/hooks");
  return {
    ...actual,
    useDimensions: () => {
      const { width } = mockViewport;
      const { SMALL, MEDIUM } = actual.SCREEN_SIZES;
      return {
        width,
        height: 900,
        orientation: "landscape",
        isSmallScreen: width <= SMALL,
        isMediumScreen: width > SMALL && width <= MEDIUM,
        isLargeScreen: width > MEDIUM,
      };
    },
  };
});

jest.mock("expo-router", () => {
  const Stack = ({ children, screenOptions }: { children: React.ReactNode; screenOptions: { layout: { width: number } } }) => {
    mockStack.layoutWidth = screenOptions.layout.width;
    return children;
  };
  Stack.Screen = ({ name, options }: { name: string; options: { headerShown?: boolean } }) => {
    mockStack.screens[name] = options;
    return null;
  };
  return {
    Stack,
    Link: ({ children }: { children: React.ReactNode }) => children,
    router: {},
    useRouter: () => ({ navigate: jest.fn() }),
    usePathname: () => "/components",
    useGlobalSearchParams: () => ({}),
    useRootNavigationState: () => undefined,
    useIsFocused: () => mockRouter.focused,
  };
});

import { PageHeading } from "../PageHeading";
import WebMainLayout from "../WebMainLayout";
import { WEB_NAV_RAIL_WIDTH } from "../navRail";

const GALLERIES = ["components", "blocks", "templates", "looks"].map((name) => `(demos)/${name}/index`);

afterEach(() => {
  mockRouter.focused = true;
});

describe("WebMainLayout", () => {
  it.each([SCREEN_SIZES.SMALL + 1, SCREEN_SIZES.MEDIUM, SCREEN_SIZES.MEDIUM + 1])(
    "measures the pane and drops the gallery headers beside the docked sidebar (%i px)",
    async (width) => {
      mockViewport.width = width;
      await render(<WebMainLayout />);

      expect(screen.getByTestId("web-nav-shell-rail")).toBeTruthy();
      expect(mockStack.layoutWidth).toBe(width - WEB_NAV_RAIL_WIDTH);
      for (const name of GALLERIES) expect(mockStack.screens[name]?.headerShown).toBe(false);
    },
  );

  it("gives the page the whole window, and the galleries their headers, without the sidebar", async () => {
    mockViewport.width = SCREEN_SIZES.SMALL;
    await render(<WebMainLayout />);

    expect(screen.getByTestId("web-nav-shell-overlay")).toBeTruthy();
    expect(mockStack.layoutWidth).toBe(SCREEN_SIZES.SMALL);
    for (const name of GALLERIES) expect(mockStack.screens[name]?.headerShown).toBeUndefined();
    expect(mockStack.screens["(tabs)"]?.headerShown).toBe(false);
  });
});

describe("PageHeading", () => {
  const realOS = Platform.OS;
  beforeEach(() => {
    Platform.OS = "web";
  });
  afterEach(() => {
    Platform.OS = realOS;
  });

  const heading = (name: string) => <PageHeading screen={name} title="Title" />;

  it("is the h1 where the header is hidden, and absent where the header shows", async () => {
    mockViewport.width = SCREEN_SIZES.SMALL + 1;
    const view = await render(heading("(demos)/components/index"));
    expect(screen.getByRole("header", { name: "Title" }).props["aria-level"]).toBe(1);

    mockViewport.width = SCREEN_SIZES.SMALL;
    await view.rerender(heading("(demos)/components/index"));
    expect(screen.queryByText("Title")).toBeNull();

    // Explore has no stack header at any web width.
    await view.rerender(heading("(tabs)"));
    expect(screen.getByRole("header", { name: "Title" })).toBeTruthy();
  });

  it("keeps its text but not the h1 on a screen under the top one", async () => {
    mockRouter.focused = false;
    await render(heading("(tabs)"));
    expect(screen.getByText("Title")).toBeTruthy();
    expect(screen.queryByRole("header")).toBeNull();
  });

  it("is not on iOS or Android, where the header always shows", async () => {
    Platform.OS = "ios";
    await render(heading("(tabs)"));
    expect(screen.queryByText("Title")).toBeNull();
  });
});
