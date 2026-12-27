/**
 * Web navigation shell — breakpoint selection, drawer content, and
 * active-route highlighting.
 *
 * `useDimensions` is mocked with a width-driven fake: under jest the platform
 * is native, where the real hook returns `useWindowDimensions` and ignores
 * the SSR viewport context the web build resolves from — there is no way to
 * drive the real hook to a chosen width here. The fake computes its flags
 * from the REAL `SCREEN_SIZES` with the hook's own comparisons, so the
 * boundary tests still pin `useNavRailDocks`'s "wider than SMALL" to the
 * actual token.
 */
import React from "react";
import { Animated } from "react-native";
import { fireEvent, render, screen, within } from "@testing-library/react-native";
import { useThemeStore } from "@mrmeg/expo-ui/state";
import { SCREEN_SIZES } from "@mrmeg/expo-ui/hooks";

const mockViewport = { width: 1280, height: 900 };

jest.mock("@mrmeg/expo-ui/hooks", () => {
  const actual = jest.requireActual("@mrmeg/expo-ui/hooks");
  const sizes = actual.SCREEN_SIZES as { SMALL: number; MEDIUM: number };
  return {
    ...actual,
    useDimensions: () => {
      const { width, height } = mockViewport;
      return {
        width,
        height,
        orientation: width > height ? "landscape" : "portrait",
        isSmallScreen: width <= sizes.SMALL,
        isMediumScreen: width > sizes.SMALL && width <= sizes.MEDIUM,
        isLargeScreen: width > sizes.MEDIUM,
      };
    },
  };
});

import { DrawerNavContent } from "../DrawerNavContent";
import { DEMO_LOOKS } from "@/client/showcase/looks";
import {
  WEB_NAV_TEST_IDS,
  WEB_STACK_HEADER_ATTRIBUTE,
  WEB_TOP_BAR_HEIGHT,
  WebNavShell,
  getWebNavShellCss,
  webStackScreenLayout,
} from "../WebNavShell";
import { GALLERY_HOME, NAV_DESTINATIONS } from "../navDestinations";
import {
  COMPONENT_CATEGORIES,
  COMPONENT_CATEGORY_LABELS,
} from "@/client/showcase/filters";
import {
  BLOCKS,
  COMPONENTS,
  SCREEN_TEMPLATES,
  getBlockCount,
  getComponentCount,
} from "@/client/showcase/registry";

// The overlay drawer drives open/close through Animated; stub timing/parallel
// to settle synchronously (same idiom as packages/ui's Drawer.test.tsx) so a
// close finishes inside the same act() and the unmount assertions are
// deterministic — and nothing animates across the test boundary.
const realAnimated = {
  timing: Animated.timing,
  parallel: Animated.parallel,
};

beforeAll(() => {
  const settleSync = (value: Animated.Value, config: { toValue?: unknown }) => ({
    start: (cb?: (result: { finished: boolean }) => void) => {
      if (typeof config?.toValue === "number") {
        value.setValue(config.toValue);
      }
      cb?.({ finished: true });
    },
    stop: () => {},
    reset: () => {},
  });
  (Animated as unknown as { timing: unknown }).timing = settleSync;
  (Animated as unknown as { parallel: unknown }).parallel = (
    animations: Array<{ start?: () => void }>,
  ) => ({
    start: (cb?: (result: { finished: boolean }) => void) => {
      animations.forEach((a) => a?.start?.());
      cb?.({ finished: true });
    },
    stop: () => {},
  });
});

afterAll(() => {
  (Animated as unknown as { timing: unknown }).timing = realAnimated.timing;
  (Animated as unknown as { parallel: unknown }).parallel = realAnimated.parallel;
});

// Render portal + full-window-overlay content inline so the overlay drawer's
// tree is assertable without a host.
jest.mock("@rn-primitives/portal", () => ({
  Portal: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
  PortalHost: () => null,
}));

jest.mock("react-native-screens", () => ({
  FullWindowOverlay: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
}));

// ---------------------------------------------------------------------------
// Router mock — mutable pathname/params, and the REAL expo-router Slot behind
// `Link asChild` so the drawer rows exercise the same prop merge that broke
// array styles on web SSR (see linkPressableStyle.ts). Every recorded child
// style must therefore be a flat object.
// ---------------------------------------------------------------------------

const route: { pathname: string; params: { category?: string } } = {
  pathname: "/",
  params: {},
};
const mockNavigate = jest.fn();

jest.mock("expo-router", () => {
  const React_ = require("react");
  const { Text } = require("react-native");
  const { Slot } = require("expo-router/build/ui/Slot");

  const linkAsChildStyles: { testID?: string; style: unknown }[] = [];

  function Link({ asChild, href, children, ...rest }: Record<string, unknown> & {
    asChild?: boolean;
    children?: React.ReactNode;
  }) {
    if (asChild && React_.isValidElement(children)) {
      const { testID, style } = (
        children as React.ReactElement<{ testID?: string; style?: unknown }>
      ).props;
      linkAsChildStyles.push({ testID, style });
    }
    const Component = asChild ? Slot : Text;
    return React_.createElement(Component, rest, children);
  }

  return {
    useRouter: () => ({
      navigate: (href: string) => mockNavigate(href),
      push: jest.fn(),
      replace: jest.fn(),
      back: jest.fn(),
      canGoBack: jest.fn(() => true),
      setParams: jest.fn(),
    }),
    useLocalSearchParams: () => route.params,
    useGlobalSearchParams: () => route.params,
    useSegments: () => [],
    usePathname: () => route.pathname,
    useRootNavigationState: () => undefined,
    Link,
    Stack: { Screen: "Screen" },
    Redirect: "Redirect",
    __linkAsChildStyles: linkAsChildStyles,
  };
});

const linkAsChildStyles: { testID?: string; style: unknown }[] =
   
  (require("expo-router") as { __linkAsChildStyles: { testID?: string; style: unknown }[] })
    .__linkAsChildStyles;

function renderShellAt(width: number) {
  mockViewport.width = width;
  return render(
    <WebNavShell>
      <React.Fragment />
    </WebNavShell>,
  );
}

beforeEach(() => {
  route.pathname = "/";
  route.params = {};
  linkAsChildStyles.length = 0;
});

afterEach(() => {
  useThemeStore.getState().setTheme("light");
});

describe("WebNavShell breakpoint selection", () => {
  it("docks the rail on a desktop viewport", async () => {
    await renderShellAt(1280);

    expect(screen.getByTestId("web-nav-shell-rail")).toBeTruthy();
    expect(screen.getByTestId("web-nav-rail")).toBeTruthy();
    expect(screen.queryByTestId("web-nav-menu-button")).toBeNull();
    // The persistent rail's content is always mounted.
    expect(screen.getByTestId("drawer-nav-content")).toBeTruthy();
  });

  it("collapses the rail from its header toggle and docks it again from the top bar", async () => {
    await renderShellAt(1280);

    await fireEvent.press(screen.getByTestId("drawer-sidebar-toggle"));
    expect(screen.getByTestId("web-nav-shell-collapsed")).toBeTruthy();
    expect(screen.queryByTestId("web-nav-rail")).toBeNull();

    await fireEvent.press(screen.getByTestId("web-nav-rail-open"));
    expect(screen.getByTestId("web-nav-shell-rail")).toBeTruthy();
    expect(screen.getByTestId("drawer-sidebar-toggle")).toBeTruthy();
  });

  it("uses the top bar + overlay below the breakpoint", async () => {
    await renderShellAt(390);

    expect(screen.getByTestId("web-nav-shell-overlay")).toBeTruthy();
    expect(screen.getByTestId("web-nav-menu-button")).toBeTruthy();
    expect(screen.queryByTestId("web-nav-shell-rail")).toBeNull();
  });

  it("docks above SCREEN_SIZES.SMALL (isSmallScreen is <=)", async () => {
    const atBoundary = await renderShellAt(SCREEN_SIZES.SMALL);
    expect(screen.getByTestId("web-nav-shell-overlay")).toBeTruthy();
    await atBoundary.unmount();

    await renderShellAt(SCREEN_SIZES.SMALL + 1);
    expect(screen.getByTestId("web-nav-shell-rail")).toBeTruthy();
  });

  it("opens the overlay drawer from the menu button and closes on navigation", async () => {
    await renderShellAt(390);

    // Closed until asked for.
    expect(screen.queryByTestId("drawer-nav-content")).toBeNull();

    await fireEvent.press(screen.getByTestId("web-nav-menu-button"));
    expect(screen.getByTestId("drawer-nav-content")).toBeTruthy();

    // Any nav item press reports back through onNavigate and closes the drawer.
    await fireEvent.press(screen.getByTestId("drawer-nav-templates"));
    expect(screen.queryByTestId("drawer-nav-content")).toBeNull();
  });
});

describe("WebNavShell under web document scrolling", () => {
  it("marks the top bar, rail and content pane the stylesheet targets", async () => {
    await renderShellAt(390);
    expect(screen.getByTestId(WEB_NAV_TEST_IDS.topBar)).toBeTruthy();
    expect(screen.getByTestId(WEB_NAV_TEST_IDS.pane)).toBeTruthy();
    await renderShellAt(1280);
    expect(screen.getByTestId(WEB_NAV_TEST_IDS.rail)).toBeTruthy();
  });

  it("keeps the chrome in place with app-set test IDs, never generated class names", () => {
    const css = getWebNavShellCss();
    expect(css).toContain("#root [data-testid=\"web-nav-top-bar\"]{position:sticky;top:0;z-index:20;transition:transform 200ms cubic-bezier(0.2,0,0,1)}");
    expect(css).toContain("#root [data-testid=\"web-nav-rail\"]{position:sticky;top:0;align-self:flex-start;height:100vh;height:100dvh}");
    // Stack headers stick under the top bar where there is one.
    expect(css).toContain(`top:${WEB_TOP_BAR_HEIGHT}px`);
    expect(css).not.toMatch(/\.css-|\.r-[a-z]/);
  });

  it("slides the top bar and sticky stack headers on scroll down, and not under reduced motion", () => {
    const css = getWebNavShellCss();
    const rail = "#root [data-testid=\"web-nav-shell-rail\"]";
    const topBar = "[data-testid=\"web-nav-top-bar\"]";
    const header = `div:has(+ div > div > [${WEB_STACK_HEADER_ATTRIBUTE}="sticky"])`;
    expect(css).toContain(`html[data-web-top-bar="hidden"] #root ${topBar}:not(:has(:focus-visible)){transform:translateY(-100%)}`);
    expect(css).toContain(`html[data-web-top-bar="hidden"] ${rail} ${header}:not(:has(:focus-visible)){transform:translateY(-100%)}`);
    expect(css).toMatch(/@media \(prefers-reduced-motion:reduce\)\{[^}]*transition:none\}/);
  });

  it("keeps the top bar and a header with keyboard focus on screen, with no slide to scroll into view", () => {
    const css = getWebNavShellCss();
    const overlay = "#root [data-testid=\"web-nav-shell-overlay\"]";
    const collapsed = "#root [data-testid=\"web-nav-shell-collapsed\"]";
    const topBar = "[data-testid=\"web-nav-top-bar\"]";
    const header = `div:has(+ div > div > [${WEB_STACK_HEADER_ATTRIBUTE}="sticky"])`;
    const hidden = "html[data-web-top-bar=\"hidden\"]";
    // Focus in the top bar: it does not slide, and nothing transitions.
    expect(css).toContain(`${hidden} #root ${topBar}:not(:has(:focus-visible)){transform:translateY(-100%)}`);
    expect(css).toContain(`#root ${topBar}:has(:focus-visible),#root ${header}:has(:focus-visible){transition:none}`);
    // Focus in a header under a top bar: it stays, moved up to the top of the window.
    expect(css).toContain(`${hidden} ${overlay} ${header}:not(:has(:focus-visible)),${hidden} ${collapsed} ${header}:not(:has(:focus-visible)){transform:translateY(calc(-100% - ${WEB_TOP_BAR_HEIGHT}px))}`);
    expect(css).toContain(`${hidden} ${overlay} ${header}:has(:focus-visible),${hidden} ${collapsed} ${header}:has(:focus-visible){transform:translateY(-${WEB_TOP_BAR_HEIGHT}px)}`);
  });

  it("puts each :has() on the top bar or a header, never on the shell, and never nests it", () => {
    // The shell holds the whole app: a :has() whose subject is the shell (or
    // any box used as an ancestor in a selector) makes every DOM change
    // restyle all of it. Every compound is inspected: a :has() may sit only in
    // a selector's last compound, and that compound must be the top bar or a
    // stack header.
    const topBar = "[data-testid=\"web-nav-top-bar\"]";
    const header = `div:has(+ div > div > [${WEB_STACK_HEADER_ATTRIBUTE}="sticky"])`;
    const misplacedHas = (css: string) =>
      css
        .replace(/@media[^{]*\{/g, "")
        .split("}")
        .map((rule) => rule.split("{")[0]!.trim())
        .filter(Boolean)
        .flatMap((list) => list.split(/,(?![^(]*\))/))
        .filter((selector) => {
          // Split on descendant combinators outside parentheses.
          const compounds = selector.trim().split(/ (?![^(]*\))/);
          return compounds.some(
            (compound, index) =>
              compound.includes(":has(") &&
              (index !== compounds.length - 1 || !(compound.startsWith(topBar) || compound.startsWith(header))),
          );
        });

    expect(misplacedHas(getWebNavShellCss())).toEqual([]);
    // The check itself catches a :has() on the shell or the overlay element, last compound or not.
    const overlay = "#root [data-testid=\"web-nav-shell-overlay\"]";
    expect(misplacedHas(`${overlay}:has(:focus-visible) ${topBar}{transition:none}`)).toHaveLength(1);
    expect(misplacedHas(`${overlay}:has(:focus-visible){transition:none}`)).toHaveLength(1);
    expect(misplacedHas(`#root [data-testid="web-nav-shell-rail"]:has(${topBar}){top:0}`)).toHaveLength(1);
    expect(misplacedHas("#root div:has([data-testid=\"web-nav-pane\"]){top:0}")).toHaveLength(1);

    // `:has()` is never nested: a browser drops a rule that nests it.
    const css = getWebNavShellCss();
    for (const rule of css.split("\n")) {
      for (const part of rule.split(/:has\(/).slice(1)) {
        let depth = 1;
        let i = 0;
        for (; i < part.length && depth > 0; i++) {
          if (part[i] === "(") depth++;
          if (part[i] === ")") depth--;
        }
        expect(part.slice(0, i)).not.toContain(":has(");
      }
    }
  });

  it("sticks a stack header found from its screen's marker, never from the navigator's depth", () => {
    const css = getWebNavShellCss();
    expect(css).toContain(`#root div:has(+ div > div > [${WEB_STACK_HEADER_ATTRIBUTE}="sticky"]){position:sticky;top:0;z-index:10;transition:transform 200ms cubic-bezier(0.2,0,0,1)}`);
    expect(css).not.toContain("web-nav-pane");
  });
});

describe("webStackScreenLayout", () => {
  const marked = async (options: Parameters<typeof webStackScreenLayout>[0]["options"]) => {
    // One wrapping host view, so `screen.root` spans the marker and the screen.
    await render(<Animated.View>{webStackScreenLayout({ options, children: <Animated.View testID="screen" /> })}</Animated.View>);
    expect(screen.getByTestId("screen")).toBeTruthy();
    return screen.root!.queryAll((node) => (node.props as { dataSet?: { webStackHeader?: string } }).dataSet?.webStackHeader === "sticky")
      .length;
  };

  it("marks a screen whose header shows", async () => {
    expect(await marked({})).toBe(1);
    expect(await marked({ headerShown: true })).toBe(1);
  });

  it("leaves headerless and headerTransparent screens unmarked", async () => {
    expect(await marked({ headerShown: false })).toBe(0);
    expect(await marked({ headerTransparent: true })).toBe(0);
    expect(await marked({ headerTransparent: { web: true } })).toBe(0);
    expect(await marked({ headerTransparent: { web: false } })).toBe(1);
  });
});

describe("DrawerNavContent", () => {
  it.each(["light", "dark"] as const)(
    "renders the library nav with registry counts (%s)",
    async (scheme) => {
      useThemeStore.getState().setTheme(scheme);
      await render(<DrawerNavContent />);

      expect(screen.getByTestId("drawer-wordmark")).toBeTruthy();
      expect(screen.getByTestId("drawer-search")).toBeTruthy();
      expect(screen.getByTestId("drawer-theme-toggle")).toBeTruthy();

      // Counts come from the registries, never hardcoded copy.
      expect(screen.getAllByText(String(getComponentCount())).length).toBeGreaterThan(0);
      expect(screen.getAllByText(String(getBlockCount())).length).toBeGreaterThan(0);
      expect(screen.getAllByText(String(SCREEN_TEMPLATES.length)).length).toBeGreaterThan(0);

      // App destinations (Explore is in Library, so it isn't repeated).
      for (const destination of NAV_DESTINATIONS) {
        if (destination.name === "index") continue;
        expect(screen.getByTestId(`drawer-nav-${destination.name}`)).toBeTruthy();
      }
    },
  );

  it("highlights exactly the active route", async () => {
    route.pathname = "/components";
    await render(<DrawerNavContent />);

    const selectedOf = (testID: string) =>
      screen.getByTestId(testID).props.accessibilityState?.selected;

    expect(selectedOf("drawer-nav-components")).toBe(true);
    expect(selectedOf("drawer-nav-explore")).toBe(false);
    expect(selectedOf("drawer-nav-blocks")).toBe(false);
    expect(selectedOf("drawer-nav-templates")).toBe(false);
    expect(selectedOf("drawer-nav-settings")).toBe(false);
  });

  it("treats a component detail page as still inside Components", async () => {
    route.pathname = "/components/Button";
    await render(<DrawerNavContent />);

    expect(
      screen.getByTestId("drawer-nav-components").props.accessibilityState?.selected,
    ).toBe(true);
  });

  it("lists Looks with its count and keeps it active on a look's detail page", async () => {
    route.pathname = "/looks/glass";
    await render(<DrawerNavContent />);

    const looks = screen.getByTestId("drawer-nav-looks");
    expect(looks.props.accessibilityState?.selected).toBe(true);
    expect(within(looks).getByText(String(DEMO_LOOKS.length))).toBeTruthy();
    expect(
      screen.getByTestId("drawer-nav-templates").props.accessibilityState?.selected,
    ).toBe(false);
  });

  it("marks Explore active only on the Explore index", async () => {
    route.pathname = GALLERY_HOME;
    await render(<DrawerNavContent />);

    expect(
      screen.getByTestId("drawer-nav-explore").props.accessibilityState?.selected,
    ).toBe(true);
    expect(
      screen.getByTestId("drawer-nav-components").props.accessibilityState?.selected,
    ).toBe(false);
  });

  it("opens Explore from the search box, and navigates nowhere when Explore is already open", async () => {
    const onNavigate = jest.fn();
    route.pathname = "/components";
    const elsewhere = await render(<DrawerNavContent onNavigate={onNavigate} />);
    await fireEvent.press(screen.getByTestId("drawer-search"));
    expect(mockNavigate).toHaveBeenCalledWith(GALLERY_HOME);
    expect(onNavigate).toHaveBeenCalledTimes(1);
    await elsewhere.unmount();

    mockNavigate.mockClear();
    route.pathname = GALLERY_HOME;
    await render(<DrawerNavContent onNavigate={onNavigate} />);
    await fireEvent.press(screen.getByTestId("drawer-search"));
    expect(mockNavigate).not.toHaveBeenCalled();
    expect(onNavigate).toHaveBeenCalledTimes(2);
  });

  it("shows the category section only on the components gallery", async () => {
    await render(<DrawerNavContent />);
    expect(screen.queryByTestId("drawer-category-nav")).toBeNull();
  });

  it("lists every component category with its count and highlights the param's", async () => {
    route.pathname = "/components";
    route.params = { category: "form" };
    await render(<DrawerNavContent />);

    expect(screen.getByTestId("drawer-category-nav")).toBeTruthy();
    // Scoped to the category list: the App section's "Media" tab shares the
    // "Media" category's label.
    const categoryNav = within(screen.getByTestId("drawer-category-nav"));
    for (const category of COMPONENT_CATEGORIES) {
      expect(categoryNav.getByText(COMPONENT_CATEGORY_LABELS[category])).toBeTruthy();
    }
    expect(
      screen.getByTestId("drawer-category-form").props.accessibilityState?.selected,
    ).toBe(true);
    expect(
      screen.getByTestId("drawer-category-all").props.accessibilityState?.selected,
    ).toBe(false);
  });

  it("lists every component by category on a component's page, and marks the open one", async () => {
    route.pathname = "/components/Switch";
    await render(<DrawerNavContent />);

    // The category filter belongs to the grid, not to one component's page.
    expect(screen.queryByTestId("drawer-category-nav")).toBeNull();

    for (const entry of COMPONENTS) {
      const row = screen.getByTestId(`drawer-component-${entry.id}`);
      expect(within(screen.getByTestId(`drawer-components-${entry.category}`)).getByTestId(row.props.testID)).toBeTruthy();
      expect({ id: entry.id, selected: row.props.accessibilityState?.selected }).toEqual({
        id: entry.id,
        selected: entry.id === "Switch",
      });
    }
    // Components itself stays the active library row.
    expect(screen.getByTestId("drawer-nav-components").props.accessibilityState?.selected).toBe(true);
  });

  it("lists every block on a block's page, and marks the open one", async () => {
    route.pathname = `/blocks/${BLOCKS[1].id}`;
    await render(<DrawerNavContent />);

    const nav = within(screen.getByTestId("drawer-block-nav"));
    for (const block of BLOCKS) {
      expect(nav.getByText(block.label)).toBeTruthy();
      expect(screen.getByTestId(`drawer-block-${block.id}`).props.accessibilityState?.selected).toBe(
        block.id === BLOCKS[1].id,
      );
    }
    expect(screen.getByTestId("drawer-nav-blocks").props.accessibilityState?.selected).toBe(true);
    expect(screen.queryByTestId("drawer-components-form")).toBeNull();
  });

  it("shows no sibling list on the blocks gallery itself", async () => {
    route.pathname = "/blocks";
    await render(<DrawerNavContent />);
    expect(screen.queryByTestId("drawer-block-nav")).toBeNull();
  });

  it("passes every Link asChild child a flat style object (linkPressableStyle contract)", async () => {
    route.pathname = "/components";
    await render(<DrawerNavContent />);

    expect(linkAsChildStyles.length).toBeGreaterThan(0);
    for (const { testID, style } of linkAsChildStyles) {
      expect({ testID, isArray: Array.isArray(style) }).toEqual({ testID, isArray: false });
    }
  });
});
