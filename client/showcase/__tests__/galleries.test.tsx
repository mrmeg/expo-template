/**
 * Gallery render smoke tests — Explore plus the three scale galleries.
 *
 * These tests mount the real screens (the Explore route file and the gallery
 * bodies behind `client/showcase/gallery.tsx`), which is deliberate: each
 * gallery's job is to turn a registry into a screen, and the
 * regression that matters is "a registry entry stopped rendering", not "a helper
 * returned the wrong array" (`filters.test.ts` covers that). Every screen is
 * rendered in **both** schemes so a `createStyles` factory that only resolves
 * light-theme colors fails here rather than in a screenshot.
 *
 * Every card renders a live component instance, so these tests pull in most of
 * `@mrmeg/expo-ui`. Three native `@expo/ui/community/*` modules are mocked
 * per-file (the global setup only intercepts the bare `@expo/ui` entry) and
 * `expo-clipboard` is mocked for the detail screen's copy button.
 */

import React from "react";
import { Pressable, View } from "react-native";
import { fireEvent, render, screen, within } from "@testing-library/react-native";
import { colors } from "@mrmeg/expo-ui/constants";
import { useThemeStore } from "@mrmeg/expo-ui/state";

import {
  BLOCKS,
  COMPONENTS,
  DEMOS,
  SCREEN_TEMPLATES,
} from "../registry";
import { COMPONENT_DETAILS } from "../details";
import {
  BLOCK_CATEGORIES,
  COMPONENT_CATEGORIES,
  COMPONENT_CATEGORY_DESCRIPTIONS,
  EXPLORE_RAIL_IDS,
  EXPLORE_TEMPLATE_PREVIEW_COUNT,
  componentsInGalleryOrder,
  countByCategory,
} from "../filters";
import { buildCategoryChips } from "../GalleryChips";
import { DEMO_LOOKS } from "../looks";
import { getPlayground } from "../playgrounds";
import { COMPONENT_USAGE } from "../usage";

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------

/**
 * `useLocalSearchParams` is a fixed `{}` in test/setup.ts, but the component
 * detail route is entirely driven by its `id` param. Re-declare the router mock
 * here with a mutable params object; everything else matches the global shape so
 * the two mocks stay interchangeable.
 */
const routeParams: { id?: string } = {};

// `AudioPlayer` (in the Audio section and the previews) imports `expo-audio`, which has no native module under Jest: opt in to the fake.
jest.mock("expo-audio", () => require("@/test/mocks/expoAudio"));

jest.mock("expo-router", () => {
  const React_ = require("react");
  const { Text } = require("react-native");
  // The REAL slot expo-router renders for `asChild`, not a stand-in. It is what
  // decides whether a child's `style` survives the prop merge, and it's the
  // whole reason the "Link asChild style flattening" block below has teeth: a
  // hand-rolled passthrough would let these screens pass here while web SSR
  // serializes a broken style attribute (see that block for the mechanism).
  const { Slot } = require("expo-router/build/ui/Slot");

  /** Every `asChild` child's raw `style`, in render order. Reset per test. */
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
    // Tab screens retitle the parent stack header on focus.
    useNavigation: () => ({ getParent: () => ({ setOptions: jest.fn() }) }),
    useFocusEffect: () => {},
    useRouter: () => ({
      push: jest.fn(),
      replace: jest.fn(),
      back: jest.fn(),
      canGoBack: jest.fn(() => true),
      setParams: jest.fn(),
    }),
    useLocalSearchParams: () => routeParams,
    useSegments: () => [],
    usePathname: () => "/",
    Link,
    Stack: { Screen: "Screen" },
    Redirect: "Redirect",
    __linkAsChildStyles: linkAsChildStyles,
  };
});

/** The recorder the mocked `Link` writes into. */
const linkAsChildStyles: { testID?: string; style: unknown }[] =
  require("expo-router").__linkAsChildStyles;

// jest-expo reports Platform.OS === "ios", so Slider / SegmentedControl /
// BottomSheet all route to their native @expo/ui community modules.
// `Video` loads through `LazyVideo`'s `import()`, which Jest cannot run (no
// --experimental-vm-modules). The Video card only needs to render a frame here.
jest.mock("@/client/components/LazyVideo", () => {
  const { createElement } = require("react");
  const { View } = require("react-native");
  return { LazyVideo: ({ testID }: { testID?: string }) => createElement(View, { testID }) };
});

jest.mock("@expo/ui/community/slider", () => {
  const { View } = require("react-native");
  return { Slider: (props: object) => <View testID="native-slider" {...props} /> };
});

jest.mock("@expo/ui/community/segmented-control", () => {
  const { View } = require("react-native");
  return {
    SegmentedControl: (props: object) => (
      <View testID="native-segmented-control" {...props} />
    ),
  };
});

jest.mock("@expo/ui/community/bottom-sheet", () => {
  const { View } = require("react-native");
  return {
    BottomSheet: ({ children }: { children?: React.ReactNode }) => (
      <View testID="native-bottom-sheet">{children}</View>
    ),
  };
});

jest.mock("expo-clipboard", () => ({
  setStringAsync: jest.fn().mockResolvedValue(true),
  getStringAsync: jest.fn().mockResolvedValue(""),
}));

// Imported after the mocks so the screens resolve the mocked modules.
/**
 * The Explore route reaches previews through `React.lazy` boundaries in
 * `lazyGallery.tsx`, and jest cannot execute the `import()` behind them. Resolve
 * them synchronously from the real gallery barrel instead, which is exactly what
 * a downloaded chunk does in the browser. The gallery screens themselves are
 * imported from the barrel: their `app/` route files are one-line lazy shells
 * (see `gallerySplitPoint.test.ts` for the invariant that keeps them that way).
 */
jest.mock("@/client/showcase/lazyGallery", () => {
  const gallery = jest.requireActual("@/client/showcase/gallery");
  const explore = jest.requireActual("@/client/showcase/explorePreviews");
  return {
    LazyPreview: gallery.Preview,
    LazyBlockStage: gallery.BlockStage,
    LazyExplorePreview: explore.ExplorePreview,
    LazyExploreSpotlight: explore.ExploreSpotlight,
  };
});

import ExploreScreen from "@/app/(main)/(tabs)/index";
import TemplateDetailScreen from "@/client/showcase/TemplateDetailScreen";
import TemplatesGalleryScreen from "@/app/(main)/(demos)/templates/index";
import {
  BlockDetailScreen,
  BlocksGalleryScreen,
  ComponentDetailScreen,
  ComponentsGalleryScreen,
} from "../gallery";
import { groupVariants } from "../ComponentDetailScreen";
import { BLOCK_USAGE, COMPONENT_PURPOSE } from "../docs.generated";
import { PLAYGROUNDS } from "../playgrounds";

// ---------------------------------------------------------------------------
// Scheme matrix
// ---------------------------------------------------------------------------

const SCHEMES = ["light", "dark"] as const;

function setScheme(scheme: (typeof SCHEMES)[number]) {
  useThemeStore.setState({ userTheme: scheme, systemTheme: scheme, colorOverrides: {} });
}

beforeEach(() => {
  setScheme("light");
  delete routeParams.id;
  linkAsChildStyles.length = 0;
});

afterEach(() => {
  useThemeStore.setState({ userTheme: "system", systemTheme: "light", colorOverrides: {} });
});

// ---------------------------------------------------------------------------
// Every screen renders in both schemes
// ---------------------------------------------------------------------------

describe.each(SCHEMES)("galleries render (%s)", (scheme) => {
  beforeEach(() => {
    setScheme(scheme);
  });

  it("Explore shows all three scales and the demo list", async () => {
    await render(<ExploreScreen />);

    expect(screen.getByTestId("explore-screen")).toBeTruthy();
    expect(screen.getByTestId("explore-component-rail")).toBeTruthy();
    expect(screen.getByText("Components")).toBeTruthy();
    expect(screen.getByText("Blocks")).toBeTruthy();
    expect(screen.getByText("Templates")).toBeTruthy();
    expect(screen.getByText("Demos & tools")).toBeTruthy();
  });

  it("components gallery renders one card per registered component", async () => {
    await render(<ComponentsGalleryScreen />);

    expect(screen.getByTestId("components-gallery")).toBeTruthy();
    for (const entry of COMPONENTS) {
      expect(screen.getByTestId(`component-card-${entry.id}`)).toBeTruthy();
    }
  });

  it("blocks gallery renders one live stage per registered block", async () => {
    await render(<BlocksGalleryScreen />);

    expect(screen.getByTestId("blocks-gallery")).toBeTruthy();
    for (const entry of BLOCKS) {
      expect(screen.getByTestId(`block-card-${entry.id}`)).toBeTruthy();
    }
  });

  it("templates gallery renders one card per registered template", async () => {
    await render(<TemplatesGalleryScreen />);

    expect(screen.getByTestId("templates-gallery")).toBeTruthy();
    for (const entry of SCREEN_TEMPLATES) {
      expect(screen.getByTestId(`template-card-${entry.id}`)).toBeTruthy();
    }
  });

  it("component detail renders a seeded component", async () => {
    routeParams.id = "Button";
    await render(<ComponentDetailScreen />);

    expect(screen.getByTestId("component-detail")).toBeTruthy();
    expect(screen.getByTestId("component-detail-variants")).toBeTruthy();
    expect(screen.getByTestId("component-detail-usage")).toBeTruthy();
  });
});

// ---------------------------------------------------------------------------
// Explore
// ---------------------------------------------------------------------------

describe("Explore", () => {
  it("renders the rail in EXPLORE_RAIL_IDS order", async () => {
    await render(<ExploreScreen />);

    for (const id of EXPLORE_RAIL_IDS) {
      expect(screen.getByTestId(`explore-rail-${id}`)).toBeTruthy();
    }
  });

  it("shows counts from the registries, never hardcoded numbers", async () => {
    await render(<ExploreScreen />);

    expect(screen.getByLabelText(`All ${COMPONENTS.length} components`)).toBeTruthy();
    expect(screen.getByLabelText(`All ${BLOCKS.length} blocks`)).toBeTruthy();
    expect(screen.getByLabelText(`All ${SCREEN_TEMPLATES.length} templates`)).toBeTruthy();
  });

  it("previews only the first EXPLORE_TEMPLATE_PREVIEW_COUNT templates", async () => {
    await render(<ExploreScreen />);

    const previewed = SCREEN_TEMPLATES.slice(0, EXPLORE_TEMPLATE_PREVIEW_COUNT);
    const deferred = SCREEN_TEMPLATES.slice(EXPLORE_TEMPLATE_PREVIEW_COUNT);

    for (const entry of previewed) {
      expect(screen.getByText(entry.label)).toBeTruthy();
    }
    // Everything else lives in the templates gallery.
    for (const entry of deferred) {
      expect(screen.queryByText(entry.description)).toBeNull();
    }
  });

  it("keeps the Pricing card in the previewed set (.maestro/templates.yml taps it)", async () => {
    await render(<ExploreScreen />);

    expect(screen.getByText("Pricing")).toBeTruthy();
    expect(screen.getByText("Plans & comparison")).toBeTruthy();
  });

  it("renders the Looks rail on every platform, one tile per look, after Templates", async () => {
    await render(<ExploreScreen />);

    const rail = screen.getByTestId("explore-look-rail");
    for (const { look } of DEMO_LOOKS) {
      expect(within(rail).getByTestId(`explore-look-${look.id}`)).toBeTruthy();
      expect(within(rail).getByText(look.name)).toBeTruthy();
    }
    expect(screen.getByTestId("explore-looks-link").props.accessibilityLabel).toBe(
      `All ${DEMO_LOOKS.length} looks`,
    );
    // Looks left the Demos list: it is a Library section now.
    expect(DEMOS.map((demo) => demo.id)).not.toContain("looks");
  });

  it("finds looks in search and links to their detail page", async () => {
    await render(<ExploreScreen />);

    await fireEvent.changeText(screen.getByTestId("explore-search"), "meridian");

    expect(screen.getByTestId("explore-hit-look-meridian")).toBeTruthy();
  });

  it("finds the styling tools in search now that they live under Looks", async () => {
    await render(<ExploreScreen />);

    await fireEvent.changeText(screen.getByTestId("explore-search"), "surface lab");

    expect(screen.getByTestId("explore-hit-tool-surface-lab")).toBeTruthy();
  });

  it("renders every demo row", async () => {
    await render(<ExploreScreen />);

    for (const demo of DEMOS) {
      expect(screen.getByText(demo.label)).toBeTruthy();
    }
  });

  it("replaces the scale sections with search results while typing", async () => {
    await render(<ExploreScreen />);

    await fireEvent.changeText(screen.getByTestId("explore-search"), "switch");

    expect(screen.getByTestId("explore-search-results")).toBeTruthy();
    expect(screen.getByTestId("explore-hit-component-Switch")).toBeTruthy();
    // The scale sections stand down while a query is active.
    expect(screen.queryByTestId("explore-component-rail")).toBeNull();
    expect(screen.queryByText("Demos & tools")).toBeNull();
  });

  it("restores the scale sections when the query is cleared", async () => {
    await render(<ExploreScreen />);
    const field = screen.getByTestId("explore-search");

    await fireEvent.changeText(field, "switch");
    expect(screen.getByTestId("explore-search-results")).toBeTruthy();

    await fireEvent.changeText(field, "");
    expect(screen.getByTestId("explore-component-rail")).toBeTruthy();
    expect(screen.queryByTestId("explore-search-results")).toBeNull();
  });

  it("shows an empty state for a query that matches nothing", async () => {
    await render(<ExploreScreen />);

    await fireEvent.changeText(screen.getByTestId("explore-search"), "zzzzz");

    expect(screen.getByTestId("explore-search-empty")).toBeTruthy();
    expect(screen.queryByTestId("explore-search-results")).toBeNull();
  });

  it("finds hits in all three tiers", async () => {
    await render(<ExploreScreen />);

    for (const [kind, entries] of [["component", COMPONENTS], ["block", BLOCKS], ["template", SCREEN_TEMPLATES]] as const) {
      // `init` can prune every template, so a tier may be empty.
      for (const entry of entries.slice(0, 1)) {
        await fireEvent.changeText(screen.getByTestId("explore-search"), entry.id);
        expect(screen.getByTestId(`explore-hit-${kind}-${entry.id}`)).toBeTruthy();
      }
    }
  });
});

// ---------------------------------------------------------------------------
// Components gallery
// ---------------------------------------------------------------------------

describe("components gallery", () => {
  // Asserted via the section descriptions, not the labels: a label like "Form"
  // appears on both the chip and the heading, so it isn't a unique selector.
  it("groups every component under a category heading by default", async () => {
    await render(<ComponentsGalleryScreen />);

    for (const category of COMPONENT_CATEGORIES) {
      expect(screen.getByText(COMPONENT_CATEGORY_DESCRIPTIONS[category])).toBeTruthy();
    }
  });

  it("narrows the grid to one category when a chip is selected", async () => {
    await render(<ComponentsGalleryScreen />);

    await fireEvent.press(screen.getByTestId("components-chips-overlay"));

    expect(screen.getByTestId("component-card-Dialog")).toBeTruthy();
    expect(screen.queryByTestId("component-card-Button")).toBeNull();
    // The other headings go with their cards.
    expect(screen.getByText(COMPONENT_CATEGORY_DESCRIPTIONS.overlay)).toBeTruthy();
    expect(screen.queryByText(COMPONENT_CATEGORY_DESCRIPTIONS.form)).toBeNull();
  });

  it("returns to the full grid via the All chip", async () => {
    await render(<ComponentsGalleryScreen />);

    await fireEvent.press(screen.getByTestId("components-chips-overlay"));
    expect(screen.queryByTestId("component-card-Button")).toBeNull();

    await fireEvent.press(screen.getByTestId("components-chips-all"));
    expect(screen.getByTestId("component-card-Button")).toBeTruthy();
  });

  it("shows the registry count on the All chip, not a hardcoded one", async () => {
    await render(<ComponentsGalleryScreen />);
    const all = within(screen.getByTestId("components-chips-all"));
    expect(all.getByText(String(COMPONENTS.length))).toBeTruthy();
  });

  it("says what each component is for on its card, from the kit docs", async () => {
    await render(<ComponentsGalleryScreen />);
    const card = within(screen.getByTestId("component-card-Button"));
    expect(card.getByText(COMPONENT_PURPOSE.Button.useFor)).toBeTruthy();
  });

  it("shows one sample on a media card, not the component's whole sample set", async () => {
    await render(<ComponentsGalleryScreen />);
    const card = within(screen.getByTestId("component-card-Image"));
    expect(card.queryByText("scale-down")).toBeNull();
    expect(within(screen.getByTestId("component-card-AudioPlayer")).queryByText("compact")).toBeNull();
  });

  it("filters by name as you type and keeps the section heading", async () => {
    await render(<ComponentsGalleryScreen />);

    await fireEvent.changeText(screen.getByTestId("components-search"), "switch");

    expect(screen.getByTestId("component-card-Switch")).toBeTruthy();
    expect(screen.queryByTestId("component-card-Button")).toBeNull();
    expect(screen.getByText(COMPONENT_CATEGORY_DESCRIPTIONS.form)).toBeTruthy();
    expect(screen.queryByText(COMPONENT_CATEGORY_DESCRIPTIONS.media)).toBeNull();
  });

  it("finds a component by what it is for, not only by its name", async () => {
    await render(<ComponentsGalleryScreen />);

    // "verification" is in InputOTP's purpose and in no component's name.
    await fireEvent.changeText(screen.getByTestId("components-search"), "verification");

    expect(screen.getByTestId("component-card-InputOTP")).toBeTruthy();
    expect(screen.queryByTestId("component-card-Button")).toBeNull();
  });

  it("shows an empty state for a filter that matches nothing, and clears it", async () => {
    await render(<ComponentsGalleryScreen />);

    await fireEvent.changeText(screen.getByTestId("components-search"), "zzzz-not-a-component");
    expect(screen.getByTestId("components-empty")).toBeTruthy();

    await fireEvent.press(screen.getByTestId("components-search-clear"));
    expect(screen.queryByTestId("components-empty")).toBeNull();
    expect(screen.getByTestId("component-card-Button")).toBeTruthy();
  });

  it("applies the category chip and the filter together", async () => {
    await render(<ComponentsGalleryScreen />);

    await fireEvent.press(screen.getByTestId("components-chips-overlay"));
    await fireEvent.changeText(screen.getByTestId("components-search"), "dialog");

    expect(screen.getByTestId("component-card-Dialog")).toBeTruthy();
    expect(screen.queryByTestId("component-card-Drawer")).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Blocks gallery
// ---------------------------------------------------------------------------

describe("blocks gallery", () => {
  it("renders each block's live content, not a placeholder", async () => {
    await render(<BlocksGalleryScreen />);

    // Strings owned by the block components themselves.
    expect(screen.getByText("Sign in to book a lane")).toBeTruthy();
  });

  it("lists each block's recipe as links into the component detail", async () => {
    await render(<BlocksGalleryScreen />);

    for (const block of BLOCKS) {
      // Scoped to the card: recipes overlap, so the chip testIDs are only unique within a block.
      const card = within(screen.getByTestId(`block-card-${block.id}`));
      for (const componentId of block.recipe) {
        expect(card.getByTestId(`recipe-chip-${componentId}`)).toBeTruthy();
      }
    }
  });

  it("opens a block's own page from its heading", async () => {
    await render(<BlocksGalleryScreen />);
    for (const block of BLOCKS) {
      expect(screen.getByTestId(`block-open-${block.id}`)).toBeTruthy();
    }
  });

  it("filters to one category via a chip", async () => {
    await render(<BlocksGalleryScreen />);

    await fireEvent.press(screen.getByTestId("blocks-chips-auth"));

    for (const block of BLOCKS) {
      expect(screen.queryByTestId(`block-card-${block.id}`) !== null).toBe(block.category === "auth");
    }
  });

  // "Social proof 0" shipped as a tappable chip whose only effect was to empty
  // the gallery. Asserted against the live registry rather than a hardcoded id:
  // whichever category is empty is the one that must not offer a chip.
  it("offers no chip for a category with no blocks", async () => {
    await render(<BlocksGalleryScreen />);

    const counts = countByCategory(BLOCKS, BLOCK_CATEGORIES);
    const empty = BLOCK_CATEGORIES.filter((category) => counts[category] === 0);

    for (const category of empty) {
      expect(screen.queryByTestId(`blocks-chips-${category}`)).toBeNull();
    }
    for (const category of BLOCK_CATEGORIES.filter((c) => counts[c] > 0)) {
      expect(screen.getByTestId(`blocks-chips-${category}`)).toBeTruthy();
    }
    expect(screen.getByTestId("blocks-chips-all")).toBeTruthy();
  });
});

// ---------------------------------------------------------------------------
// Chip building
// ---------------------------------------------------------------------------

describe("buildCategoryChips", () => {
  const LABELS = { form: "Form", overlay: "Overlay" } as const;

  it("drops zero-count categories so no chip selects an empty gallery", () => {
    const chips = buildCategoryChips(
      ["form", "overlay"],
      LABELS,
      { form: 2, overlay: 0 },
      "All",
      2,
    );
    expect(chips.map((chip) => chip.value)).toEqual(["all", "form"]);
  });

  it("keeps the All chip even when every category is empty", () => {
    const chips = buildCategoryChips(
      ["form", "overlay"],
      LABELS,
      { form: 0, overlay: 0 },
      "All",
      0,
    );
    expect(chips.map((chip) => chip.value)).toEqual(["all"]);
  });

  it("preserves the declared category order and counts", () => {
    const chips = buildCategoryChips(
      ["form", "overlay"],
      LABELS,
      { form: 1, overlay: 3 },
      "All",
      4,
    );
    expect(chips).toEqual([
      { value: "all", label: "All", count: 4 },
      { value: "form", label: "Form", count: 1 },
      { value: "overlay", label: "Overlay", count: 3 },
    ]);
  });
});

// ---------------------------------------------------------------------------
// Templates gallery
// ---------------------------------------------------------------------------

describe("templates gallery", () => {
  it("labels the All chip with the registry total", async () => {
    await render(<TemplatesGalleryScreen />);
    expect(screen.getByTestId("templates-chips-all")).toBeTruthy();
    expect(screen.getByText(String(SCREEN_TEMPLATES.length))).toBeTruthy();
  });

  it("filters to one category via a chip", async () => {
    await render(<TemplatesGalleryScreen />);

    await fireEvent.press(screen.getByTestId("templates-chips-marketing"));

    const marketing = SCREEN_TEMPLATES.filter((entry) => entry.category === "marketing");
    const rest = SCREEN_TEMPLATES.filter((entry) => entry.category !== "marketing");
    expect(marketing.length).toBeGreaterThan(0);

    for (const entry of marketing) {
      expect(screen.getByTestId(`template-card-${entry.id}`)).toBeTruthy();
    }
    for (const entry of rest) {
      expect(screen.queryByTestId(`template-card-${entry.id}`)).toBeNull();
    }
  });

  it("shows the registry id on each card so a folder is findable", async () => {
    await render(<TemplatesGalleryScreen />);
    for (const entry of SCREEN_TEMPLATES) expect(screen.getByText(entry.id)).toBeTruthy();
  });
});

describe("template page", () => {
  it.each(SCREEN_TEMPLATES.map((entry) => entry.id))("%s shows its folder, usage and commands", async (id) => {
    routeParams.id = id;
    await render(<TemplateDetailScreen />);

    expect(within(screen.getByTestId("template-detail-folder")).getByText(`client/templates/${id}/`)).toBeTruthy();
    expect(
      within(screen.getByTestId("template-detail-usage")).getByText(`@/client/templates/${id}/Screen`, { exact: false }),
    ).toBeTruthy();
    expect(
      within(screen.getByTestId("template-detail-init")).getByText(`bun run init --templates ${id}`),
    ).toBeTruthy();
    expect(screen.getByTestId("template-detail-open")).toBeTruthy();
    expect(screen.getByTestId("template-detail-code")).toHaveTextContent("See the code");
  });

  it("has an empty state for an id that isn't in the registry", async () => {
    routeParams.id = "not-a-template";
    await render(<TemplateDetailScreen />);
    expect(screen.getByTestId("template-detail-missing")).toBeTruthy();
  });
});

// ---------------------------------------------------------------------------
// Component detail
// ---------------------------------------------------------------------------

describe("component detail", () => {
  // One case per seeded id rather than a loop inside one test: several previews
  // start RN Animated timings, and mounting ten screens in a single test leaves
  // those timers to fire across renders (which crashes the Animated native-driver
  // path under the test renderer). RNTL cleans up between tests.
  it.each(Object.keys(COMPONENT_DETAILS))("renders seeded variants for %s", async (id) => {
    routeParams.id = id;
    await render(<ComponentDetailScreen />);

    expect(screen.getByTestId("component-detail-variants")).toBeTruthy();
    expect(screen.getByTestId("component-detail-usage")).toBeTruthy();
  });

  const unseeded = COMPONENTS.map((entry) => entry.id).filter(
    (id) => !(id in COMPONENT_DETAILS) && !getPlayground(id),
  );

  it("has code to copy for every component", () => {
    expect(unseeded.filter((id) => !COMPONENT_USAGE[id])).toEqual([]);
    // An example nobody sees goes stale: these pages show their own instead.
    expect(Object.keys(COMPONENT_USAGE).filter((id) => !unseeded.includes(id))).toEqual([]);
  });

  it("falls back to the live preview and a usage example for an unseeded component", async () => {
    routeParams.id = unseeded[0];

    await render(<ComponentDetailScreen />);

    expect(screen.queryByTestId("component-detail-variants")).toBeNull();
    expect(screen.getByTestId("component-detail-preview")).toBeTruthy();
    expect(screen.getByTestId("component-detail-import")).toBeTruthy();
    expect(screen.getByTestId("component-detail-usage")).toBeTruthy();
  });

  it("links to the component's guide and the install steps", async () => {
    routeParams.id = "Badge";
    await render(<ComponentDetailScreen />);

    expect(screen.getByTestId("component-detail-doc")).toHaveTextContent(
      "Badge guide: rules and edge cases",
    );
    expect(screen.getByTestId("component-detail-install")).toBeTruthy();
  });

  it("shows the copyable import line for the requested component", async () => {
    routeParams.id = "Badge";
    await render(<ComponentDetailScreen />);

    expect(
      screen.getByText("import { Badge } from \"@mrmeg/expo-ui/components/Badge\";"),
    ).toBeTruthy();
  });

  it("copies the snippet to the clipboard", async () => {
    const Clipboard = require("expo-clipboard");
    routeParams.id = "Badge";
    await render(<ComponentDetailScreen />);

    await fireEvent.press(screen.getByTestId("component-detail-import-copy"));

    expect(Clipboard.setStringAsync).toHaveBeenCalledWith(
      "import { Badge } from \"@mrmeg/expo-ui/components/Badge\";",
    );
  });

  it("renders an empty state for an id that isn't in the registry", async () => {
    routeParams.id = "NotAComponent";
    await render(<ComponentDetailScreen />);

    expect(screen.getByTestId("component-detail-missing")).toBeTruthy();
    expect(screen.queryByTestId("component-detail")).toBeNull();
  });

  it("renders an empty state when no id is supplied at all", async () => {
    await render(<ComponentDetailScreen />);
    expect(screen.getByTestId("component-detail-missing")).toBeTruthy();
  });

  it("opens with what the component is for and what it replaces", async () => {
    routeParams.id = "Badge";
    await render(<ComponentDetailScreen />);

    const purpose = within(screen.getByTestId("component-detail-purpose"));
    expect(purpose.getByText(COMPONENT_PURPOSE.Badge.useFor)).toBeTruthy();
    expect(purpose.getByText(COMPONENT_PURPOSE.Badge.insteadOf!, { exact: false })).toBeTruthy();
  });

  it("gives a component with a playground its stage, controls and code", async () => {
    routeParams.id = "Button";
    await render(<ComponentDetailScreen />);

    expect(screen.getByTestId("component-detail-playground-stage")).toBeTruthy();
    expect(screen.getByTestId("component-detail-playground-controls")).toBeTruthy();
    // No preview stage as well: the playground is the live instance.
    expect(screen.queryByTestId("component-detail-preview")).toBeNull();
  });

  it("rewrites the code when a control changes, and resets", async () => {
    routeParams.id = "Button";
    await render(<ComponentDetailScreen />);

    const code = () => within(screen.getByTestId("component-detail-playground-code"));
    const start = ["<Button", "  text=\"Save changes\"", "  onPress={handleSave}", "/>"].join("\n");
    expect(code().getByText(start)).toBeTruthy();
    expect(screen.queryByTestId("component-detail-playground-reset")).toBeNull();

    await fireEvent.press(screen.getByTestId("component-detail-playground-preset-outline"));
    expect(
      code().getByText(
        ["<Button", "  preset=\"outline\"", "  text=\"Save changes\"", "  onPress={handleSave}", "/>"].join("\n"),
      ),
    ).toBeTruthy();

    await fireEvent.press(screen.getByTestId("component-detail-playground-reset"));
    expect(code().getByText(start)).toBeTruthy();
  });

  it("shows the gallery preview on the stage for a component with neither playground nor examples", async () => {
    const plain = COMPONENTS.find((entry) => !(entry.id in COMPONENT_DETAILS) && !(entry.id in PLAYGROUNDS));
    expect(plain).toBeTruthy();
    routeParams.id = plain!.id;
    await render(<ComponentDetailScreen />);

    expect(screen.getByTestId("component-detail-preview")).toBeTruthy();
    expect(screen.queryByTestId("component-detail-playground")).toBeNull();
  });

  it("shows a sample set as examples beside the playground, when the card shows only one sample", async () => {
    routeParams.id = "Image";
    await render(<ComponentDetailScreen />);

    expect(screen.getByTestId("component-detail-playground-stage")).toBeTruthy();
    // The fits, positions and states that used to fill Image's gallery card.
    const samples = within(screen.getByTestId("component-detail-samples"));
    expect(samples.getByText("scale-down")).toBeTruthy();
    expect(samples.getByText("error state")).toBeTruthy();
  });

  it("puts the sample set on the stage for a component with no playground", async () => {
    routeParams.id = "AudioPlayer";
    await render(<ComponentDetailScreen />);

    const stage = within(screen.getByTestId("component-detail-preview"));
    expect(stage.getByText("compact")).toBeTruthy();
    expect(stage.getByText("full, source that fails to load")).toBeTruthy();
    expect(screen.queryByTestId("component-detail-samples")).toBeNull();
  });

  it("links to the blocks that use the component", async () => {
    routeParams.id = "Button";
    await render(<ComponentDetailScreen />);

    const usedIn = within(screen.getByTestId("component-detail-used-in"));
    for (const block of BLOCKS.filter((entry) => entry.recipe.includes("Button"))) {
      expect(usedIn.getByTestId(`component-detail-block-${block.id}`)).toBeTruthy();
    }
  });

  it("has no Used in section for a component no block uses", async () => {
    const unused = COMPONENTS.find((entry) => BLOCKS.every((block) => !block.recipe.includes(entry.id)));
    expect(unused).toBeTruthy();
    routeParams.id = unused!.id;
    await render(<ComponentDetailScreen />);
    expect(screen.queryByTestId("component-detail-used-in")).toBeNull();
  });

  it("pages to the components either side in gallery order", async () => {
    const ordered = componentsInGalleryOrder();
    routeParams.id = ordered[1].id;
    await render(<ComponentDetailScreen />);

    const pager = within(screen.getByTestId("component-detail-pager"));
    expect(within(pager.getByTestId("component-detail-pager-previous")).getByText(ordered[0].id)).toBeTruthy();
    expect(within(pager.getByTestId("component-detail-pager-next")).getByText(ordered[2].id)).toBeTruthy();
  });

  it("offers no Previous on the first component and no Next on the last", async () => {
    const ordered = componentsInGalleryOrder();

    routeParams.id = ordered[0].id;
    const first = await render(<ComponentDetailScreen />);
    expect(screen.queryByTestId("component-detail-pager-previous")).toBeNull();
    expect(screen.getByTestId("component-detail-pager-next")).toBeTruthy();
    await first.unmount();

    routeParams.id = ordered[ordered.length - 1].id;
    await render(<ComponentDetailScreen />);
    expect(screen.getByTestId("component-detail-pager-previous")).toBeTruthy();
    expect(screen.queryByTestId("component-detail-pager-next")).toBeNull();
  });
});

describe("groupVariants", () => {
  const variant = (label: string, group?: string) => ({ label, group, render: () => <></> });

  it("keeps ungrouped variants first, named groups in order, and Checks last", () => {
    const groups = groupVariants([
      variant("tight row", "Checks"),
      variant("default", "Presets"),
      variant("plain"),
      variant("loading", "States"),
      variant("outline", "Presets"),
    ]);
    expect(groups.map((entry) => entry.group)).toEqual([null, "Presets", "States", "Checks"]);
    expect(groups[1].variants.map((entry) => entry.label)).toEqual(["default", "outline"]);
  });
});

// ---------------------------------------------------------------------------
// Block detail
// ---------------------------------------------------------------------------

describe("block detail", () => {
  it.each(BLOCKS.map((block) => block.id))("renders %s live with its code and recipe", async (id) => {
    const block = BLOCKS.find((entry) => entry.id === id)!;
    routeParams.id = id;
    await render(<BlockDetailScreen />);

    expect(screen.getByTestId("block-detail-stage")).toBeTruthy();
    // The README's example, import line first.
    expect(within(screen.getByTestId("block-detail-usage")).getByText(BLOCK_USAGE[id].code)).toBeTruthy();
    expect(within(screen.getByTestId("block-detail-folder")).getByText(`client/blocks/${id}/`)).toBeTruthy();
    for (const componentId of block.recipe) {
      expect(screen.getByTestId(`block-detail-component-${componentId}`)).toBeTruthy();
    }
  });

  it("says what each recipe component is for", async () => {
    routeParams.id = "sign-in-form";
    await render(<BlockDetailScreen />);
    const recipe = within(screen.getByTestId("block-detail-recipe"));
    expect(recipe.getByText(COMPONENT_PURPOSE.Button.useFor)).toBeTruthy();
  });

  it("pages to the blocks either side", async () => {
    for (const [index, block] of BLOCKS.entries()) {
      routeParams.id = block.id;
      const view = await render(<BlockDetailScreen />);
      for (const [side, neighbour] of [["previous", BLOCKS[index - 1]], ["next", BLOCKS[index + 1]]] as const) {
        const link = screen.queryByTestId(`block-detail-pager-${side}`);
        if (neighbour) expect(within(link!).getByText(neighbour.label)).toBeTruthy();
        else expect(link).toBeNull();
      }
      await view.unmount();
    }
  });

  it("renders an empty state for an id that isn't in the registry", async () => {
    routeParams.id = "not-a-block";
    await render(<BlockDetailScreen />);
    expect(screen.getByTestId("block-detail-missing")).toBeTruthy();
    expect(screen.queryByTestId("block-detail")).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Link asChild style flattening
// ---------------------------------------------------------------------------

/**
 * Every `<Link asChild>` child must receive ONE flat style object.
 *
 * The bug this guards (found in a browser pass, invisible to the pre-fix version
 * of this file): `<Link asChild>` renders through `expo-router`'s `Slot`, which
 * is Radix's `Slot`, and Radix merges the child's props with
 *
 *     overrideProps.style = { ...slotStyle, ...childStyle }
 *
 * Spreading an **array** index-keys it — `[a, null]` becomes `{ 0: a, 1: null }`
 * — so the style collapses entirely. On web the SSR HTML then serializes
 * `style="0:[object Object];1:[object Object]"` and hydration throws
 * `TypeError: Failed to set an indexed property [0] on 'CSSStyleDeclaration'`,
 * unmounting the whole route to the error boundary. Every gallery here shipped
 * with `style={[styles.card, …]}` and every one of them was dead on web.
 *
 * Two layers, because either alone is escapable:
 *
 *  1. The mocked `Link` records each `asChild` child's **raw** style prop, so a
 *     new `[...]` literal fails no matter where in the tree it renders — no
 *     testID needed, nothing to keep in sync with the screens.
 *  2. The rendered host element is checked for the collapse's fingerprint
 *     (numeric keys) after the real `Slot` merge, which is the shape the DOM
 *     actually receives.
 *
 * `expo-router`'s `Slot` shim throws its own dev-mode error for an array-styled
 * child, so a regression *also* takes down the render above. That error is worth
 * having but is not the guard: it's `NODE_ENV !== "production"`-only, and the
 * message points at `Slot`, not at the call site.
 */
describe("Link asChild style flattening", () => {
  /** Mounts a screen, then reports every `asChild` child style it produced. */
  async function stylesFrom(element: React.ReactElement) {
    await render(element);
    expect(linkAsChildStyles.length).toBeGreaterThan(0);
    return linkAsChildStyles;
  }

  const SCREENS: [string, () => React.ReactElement][] = [
    ["Explore", () => <ExploreScreen />],
    ["components gallery", () => <ComponentsGalleryScreen />],
    ["blocks gallery", () => <BlocksGalleryScreen />],
    // The templates gallery has no `Link asChild`: its rows are `Item`s that
    // navigate with the router, like Explore's template and search rows.
  ];

  describe.each(SCREENS)("%s", (_name, mount) => {
    it("passes a non-array style to every Link asChild child", async () => {
      const recorded = await stylesFrom(mount());

      const arrays = recorded.filter((entry) => Array.isArray(entry.style));
      expect(arrays.map((entry) => entry.testID ?? "(no testID)")).toEqual([]);
    });

    it("passes a plain object, not a Pressable style function", async () => {
      // A function-form style is legal for Pressable but not through the Slot:
      // spreading a function yields `{}`, silently dropping every rule.
      const recorded = await stylesFrom(mount());

      for (const entry of recorded) {
        expect(typeof entry.style).not.toBe("function");
      }
    });
  });

  // A resolved detail screen renders no Link; its only `asChild` child is the
  // "Back to components" link on the missing-component state.
  it("covers the detail screen's missing-component state", async () => {
    routeParams.id = "NotAComponent";
    const recorded = await stylesFrom(<ComponentDetailScreen />);

    for (const entry of recorded) {
      expect(Array.isArray(entry.style)).toBe(false);
    }
  });

  it("covers Explore's search-result rows, which only exist while querying", async () => {
    await render(<ExploreScreen />);
    linkAsChildStyles.length = 0;

    await fireEvent.changeText(screen.getByTestId("explore-search"), "sign-in");

    // The rows are `Item`s that navigate with the router, so they pass no style
    // through a Slot; any `Link asChild` still rendered must stay flat.
    expect(screen.getByTestId("explore-search-results")).toBeTruthy();
    expect(screen.getByTestId("explore-hit-block-sign-in-form")).toBeTruthy();
    for (const entry of linkAsChildStyles) {
      expect(Array.isArray(entry.style)).toBe(false);
    }
  });

  // Layer 2: the shape the host element ends up with after the real Slot merge.
  // `{ 0: {...}, 1: null }` is the exact serialization that killed hydration.
  it.each([
    ["explore-rail-Button", () => <ExploreScreen />, undefined],
    ["component-card-Button", () => <ComponentsGalleryScreen />, undefined],
    // Recipes can overlap, so this one needs a card scope.
    ["recipe-chip-Button", () => <BlocksGalleryScreen />, "block-card-sign-in-form"],
  ] as [string, () => React.ReactElement, string | undefined][])(
    "%s renders with no index-keyed style properties",
    async (testID, mount, scopeTestID) => {
      await render(mount());

      const scope = scopeTestID ? within(screen.getByTestId(scopeTestID)) : screen;
      const style = scope.getByTestId(testID).props.style as Record<string, unknown>;
      expect(Array.isArray(style)).toBe(false);
      expect(Object.keys(style).filter((key) => /^\d+$/.test(key))).toEqual([]);
    },
  );

  /**
   * The dark-mode symptom that made this visible: the detail screen's primary
   * CTA (now the "Back to components" link on the unknown-id state) rendered
   * with no fill. The `backgroundColor` lived in `styles.cta`, the
   * first entry of the array — the entry the collapse buries under key `"0"`,
   * where nothing reads it.
   */
  it("paints the detail CTA's primary fill in both schemes", async () => {
    for (const scheme of SCHEMES) {
      setScheme(scheme);
      routeParams.id = "NotAComponent";
      const view = await render(<ComponentDetailScreen />);

      const style = screen.getByTestId("component-detail-back").props
        .style as Record<string, unknown>;
      expect(style.backgroundColor).toBe(colors[scheme].colors.primary);

      // RNTL 14's `unmount` is async; an un-awaited call leaves a dangling
      // `act` scope that breaks every render after it in the file.
      await view.unmount();
    }
  });

  /**
   * The helper is the fix, so it stays the documented route. A bare `[...]`
   * literal at one of these call sites is what regressed, and this is the cheap
   * source-level reminder that the flattening isn't optional.
   */
  it("routes every gallery through linkPressableStyle", () => {
    const { readFileSync } = require("fs");
    const { join } = require("path");
    const root = join(__dirname, "..", "..", "..");

    for (const file of [
      "app/(main)/(tabs)/index.tsx",
      "client/showcase/ComponentsGalleryScreen.tsx",
      "client/showcase/ComponentDetailScreen.tsx",
      "client/showcase/BlocksGalleryScreen.tsx",
    ]) {
      expect(readFileSync(join(root, file), "utf8")).toContain("linkPressableStyle");
    }
  });

  // The regression's blast radius was "the whole route unmounts", so prove the
  // guard is wired to the real Slot rather than a permissive stand-in. The throw
  // is caught by a boundary here for the same reason it was in the browser: a
  // render-time throw takes the subtree with it.
  it("the real Slot rejects an array-styled child (why the mock uses it)", async () => {
    const { Slot } = require("expo-router/build/ui/Slot");
    const caught: Error[] = [];

    // React logs the caught error; silence it so a passing run stays quiet.
    const consoleError = jest.spyOn(console, "error").mockImplementation(() => {});
    await render(
      <ErrorBoundary onError={(error) => caught.push(error)}>
        <Slot>
          <Pressable testID="array-styled" style={[{ padding: 4 }, null]} />
        </Slot>
      </ErrorBoundary>,
    );
    consoleError.mockRestore();

    expect(caught.map((error) => error.message)).toEqual([
      expect.stringContaining("array of styles"),
    ]);
    // The subtree is gone — the fallback rendered instead of the Pressable.
    expect(screen.queryByTestId("array-styled")).toBeNull();
    expect(screen.getByTestId("boundary-fallback")).toBeTruthy();
  });
});

/** Minimal boundary: records the error and renders a marker in place of the tree. */
class ErrorBoundary extends React.Component<
  { onError: (error: Error) => void; children?: React.ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error) {
    this.props.onError(error);
  }

  render() {
    return this.state.failed ? <View testID="boundary-fallback" /> : this.props.children;
  }
}
