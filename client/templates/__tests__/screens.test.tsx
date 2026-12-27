/**
 * Reusable screen template smoke tests.
 *
 * Per the spec: "Test that screen templates render with representative
 * props/defaults and do not crash". Asserts the user-visible strings
 * land in the rendered tree — keeps the tests resilient to layout
 * refactors while still catching the common regression (a refactor
 * stops rendering the title or the action button).
 */

import "@/test/mockTheme";

import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { fireEvent, render, screen } from "@testing-library/react-native";

import { CardGridScreen } from "../card-grid/Screen";
import { ChatScreen } from "../chat/Screen";
import { ErrorScreen } from "../error/Screen";
import { FaqScreen } from "../faq/Screen";
import { NotificationListScreen } from "../notifications/Screen";
import { PricingScreen } from "../pricing/Screen";
import { SearchResultsScreen } from "../search/Screen";
import { ListScreen } from "../list/Screen";
import { SettingsScreen } from "../settings/Screen";
import { ProductScreen } from "../product/Screen";
import { WelcomeScreen } from "../welcome/Screen";

const ISLAND_INSETS = { top: 59, bottom: 34, left: 0, right: 0 };

/**
 * Every template owns its safe-area edges through `Screen` (#130 converted
 * settings/list/dashboard/profile; the rest followed). Under a Stack header the
 * default is `["bottom"]`: the scrolling surface's content clears the home
 * indicator and nothing pads the top; `["top", "bottom"]` takes the island too.
 * The node under test carries the bottom inset (a `Screen scroll`'s or a list's
 * `contentContainerStyle`, or the `Screen` view's `style`); a list screen keeps
 * the top inset on its `Screen` view. Each template registers its two cases
 * inside its own `describe` so `scripts/init.ts` strips them with the import.
 */
const insetCarrier = (testID: string) => {
  const node = screen.getByTestId(testID);
  return StyleSheet.flatten(node.props.contentContainerStyle ?? node.props.style) as Record<string, number>;
};

async function expectBottomInsetOnContent(element: React.ReactElement, testID: string) {
  await render(<SafeAreaInsetsContext.Provider value={ISLAND_INSETS}>{element}</SafeAreaInsetsContext.Provider>);
  const style = insetCarrier(testID);
  expect(style.paddingBottom).toBeGreaterThanOrEqual(ISLAND_INSETS.bottom);
  expect(style.paddingTop ?? 0).toBeLessThan(ISLAND_INSETS.top);
}

/**
 * Counts its mounts. Placed in a list screen's `header`, it remounts whenever
 * the list rebuilds its header as a new component, which is what drops a
 * search field's focus after one character and resets a chip rail's scroll.
 */
function MountProbe({ onMount }: { onMount: () => void }) {
  React.useEffect(() => {
    onMount();
    // Once per mount is the point.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- counts mounts, not renders
  }, []);
  return null;
}

async function expectTopInsetWhenHeaderless(element: React.ReactElement, testID: string) {
  await render(<SafeAreaInsetsContext.Provider value={ISLAND_INSETS}>{element}</SafeAreaInsetsContext.Provider>);
  expect(insetCarrier(testID).paddingTop).toBeGreaterThanOrEqual(ISLAND_INSETS.top);
}

describe("WelcomeScreen", () => {
  it("renders title, subtitle, primary action, and footer", async () => {
    const onPrimary = jest.fn();
    await render(
      <WelcomeScreen
        visual={<Text>Lane 4 is free</Text>}
        title="Welcome"
        subtitle="Get started"
        primaryAction={{ label: "Sign in", onPress: onPrimary }}
        footerText="By continuing you accept the terms."
      />,
    );

    expect(screen.getByText("Lane 4 is free")).toBeTruthy();
    expect(screen.getByText("Welcome")).toBeTruthy();
    expect(screen.getByText("Get started")).toBeTruthy();
    expect(screen.getByText("Sign in")).toBeTruthy();
    expect(screen.getByText("By continuing you accept the terms.")).toBeTruthy();

    await fireEvent.press(screen.getByText("Sign in"));
    expect(onPrimary).toHaveBeenCalledTimes(1);
  });
});

describe("ErrorScreen", () => {
  it("renders the variant defaults when no overrides are supplied", async () => {
    await render(<ErrorScreen variant="not-found" />);
    expect(screen.getByText("Page not found")).toBeTruthy();
    expect(
      screen.getByText("The page you're looking for doesn't exist or has been moved."),
    ).toBeTruthy();
  });

  it("prefers explicit title/description overrides", async () => {
    await render(
      <ErrorScreen
        variant="generic"
        title="Custom title"
        description="Custom description"
      />,
    );
    expect(screen.getByText("Custom title")).toBeTruthy();
    expect(screen.getByText("Custom description")).toBeTruthy();
    expect(screen.queryByText("Something went wrong")).toBeNull();
  });

  it("invokes the primary action onPress", async () => {
    const onPrimary = jest.fn();
    await render(
      <ErrorScreen
        variant="generic"
        primaryAction={{ label: "Try again", onPress: onPrimary }}
      />,
    );
    await fireEvent.press(screen.getByText("Try again"));
    expect(onPrimary).toHaveBeenCalledTimes(1);
  });

  describe("layout", () => {
    it("renders its header slot inside the screen and owns the edges it is given", async () => {
      await render(
        <SafeAreaInsetsContext.Provider value={ISLAND_INSETS}>
          <ErrorScreen edges={["bottom"]} header={<Text>Picker</Text>} variant="offline" />
        </SafeAreaInsetsContext.Provider>,
      );

      expect(screen.getByText("Picker")).toBeTruthy();
      // It scrolls (so a message too tall for the screen at a large text size
      // scrolls instead of drawing over the header slot): the insets pad the
      // scroll content, which grows to the screen so the message centres.
      const content = StyleSheet.flatten(
        screen.getByTestId("error-screen").props.contentContainerStyle,
      ) as Record<string, number>;
      expect(content.flexGrow).toBe(1);
      expect(content.paddingBottom).toBeGreaterThanOrEqual(ISLAND_INSETS.bottom);
      expect(content.paddingTop ?? 0).toBeLessThan(ISLAND_INSETS.top);
    });
  });
});

describe("ListScreen", () => {
  it("renders provided items via renderItem", async () => {
    const data = [
      { id: "1", label: "Alpha" },
      { id: "2", label: "Bravo" },
    ];
    await render(
      <ListScreen
        data={data}
        keyExtractor={(item) => item.id}
        renderItem={(item) => (
          <View>
            <Text>{item.label}</Text>
          </View>
        )}
      />,
    );
    expect(screen.getByText("Alpha")).toBeTruthy();
    expect(screen.getByText("Bravo")).toBeTruthy();
  });

  it("shows the empty state title and description when data is empty", async () => {
    await render(
      <ListScreen
        data={[]}
        keyExtractor={() => ""}
        renderItem={() => null}
        emptyTitle="Nothing yet"
        emptyDescription="Add the first one"
      />,
    );
    expect(screen.getByText("Nothing yet")).toBeTruthy();
    expect(screen.getByText("Add the first one")).toBeTruthy();
  });

  it("shows skeletons during the loading state instead of the empty UI", async () => {
    await render(
      <ListScreen
        data={[]}
        keyExtractor={() => ""}
        renderItem={() => null}
        loading
        skeletonCount={2}
        emptyTitle="Nothing yet"
      />,
    );
    expect(screen.queryByText("Nothing yet")).toBeNull();
  });

  it("keeps its header mounted while the search field is typed in, so the field keeps focus", async () => {
    const onMount = jest.fn();
    await render(
      <ListScreen
        data={[{ id: "1", title: "One" }]}
        keyExtractor={(item) => item.id}
        renderItem={(item) => <Text>{item.title}</Text>}
        searchable
        searchPlaceholder="Search people"
        header={<MountProbe onMount={onMount} />}
      />,
    );

    await fireEvent.changeText(screen.getByPlaceholderText("Search people"), "o");
    await fireEvent.changeText(screen.getByPlaceholderText("Search people"), "on");
    expect(onMount).toHaveBeenCalledTimes(1);
  });

  it("pads the list content, not the list, for the home indicator", async () => {
    await render(
      <SafeAreaInsetsContext.Provider value={{ top: 59, bottom: 34, left: 0, right: 0 }}>
        <ListScreen
          data={[{ id: "1", title: "One" }]}
          keyExtractor={(item) => item.id}
          renderItem={(item) => <Text>{item.title}</Text>}
        />
      </SafeAreaInsetsContext.Provider>,
    );

    const list = screen.getByTestId("list-screen-list");
    const content = StyleSheet.flatten(list.props.contentContainerStyle) as Record<string, number>;
    expect(content.paddingBottom).toBeGreaterThanOrEqual(34);
    const outer = StyleSheet.flatten(screen.getByTestId("list-screen").props.style) as Record<string, unknown>;
    expect(outer.paddingBottom).toBeUndefined();
  });
});

describe("ProductScreen", () => {
  const props = {
    title: "Harbour Baths",
    summary: "A public pool.",
    product: <Text>Lane 4 is free</Text>,
    action: { label: "Book a lane", onPress: jest.fn() },
  };

  it("puts the bottom inset on its content and leaves the top to the header by default", async () => {
    await expectBottomInsetOnContent(<ProductScreen {...props} />, "product-screen");
  });

  it("takes the top too when told it has no header", async () => {
    await expectTopInsetWhenHeaderless(<ProductScreen {...props} edges={["top", "bottom"]} />, "product-screen");
  });

  it("shows the product itself, the action and the facts", async () => {
    await render(<ProductScreen {...props} facts={[{ label: "Price", value: "£4.80 a swim" }]} />);
    expect(screen.getByText("Lane 4 is free")).toBeTruthy();
    expect(screen.getByText("£4.80 a swim")).toBeTruthy();
    await fireEvent.press(screen.getByText("Book a lane"));
    expect(props.action.onPress).toHaveBeenCalledTimes(1);
  });
});

describe("FaqScreen", () => {
  it("puts the bottom inset on its content and leaves the top to the header by default", async () => {
    await expectBottomInsetOnContent(<FaqScreen title="FAQ" items={[{ question: "Q?", answer: "A." }]} />, "faq-screen");
  });

  it("takes the top too when told it has no header", async () => {
    await expectTopInsetWhenHeaderless(<FaqScreen edges={["top", "bottom"]} title="FAQ" items={[{ question: "Q?", answer: "A." }]} />, "faq-screen");
  });

  it("renders questions collapsed and expands an answer on press", async () => {
    await render(
      <FaqScreen
        title="Frequently asked questions"
        items={[
          { question: "Is there a free plan?", answer: "Yes — the free plan covers up to 3 projects." },
          { question: "Can I cancel anytime?", answer: "Yes, at any time from account settings." },
        ]}
      />,
    );

    expect(screen.getByText("Frequently asked questions")).toBeTruthy();
    expect(screen.getByText("Is there a free plan?")).toBeTruthy();
    expect(screen.getByText("Can I cancel anytime?")).toBeTruthy();
    expect(screen.queryByText("Yes — the free plan covers up to 3 projects.")).toBeNull();

    await fireEvent.press(screen.getByText("Is there a free plan?"));
    expect(screen.getByText("Yes — the free plan covers up to 3 projects.")).toBeTruthy();
  });

  it("renders the still-need-help footer and invokes its action", async () => {
    const onFooterAction = jest.fn();
    await render(
      <FaqScreen
        title="FAQ"
        items={[{ question: "Q1", answer: "A1" }]}
        footerTitle="Still need help?"
        footerActionLabel="Contact support"
        onFooterAction={onFooterAction}
      />,
    );

    expect(screen.getByText("Still need help?")).toBeTruthy();
    await fireEvent.press(screen.getByText("Contact support"));
    expect(onFooterAction).toHaveBeenCalledTimes(1);
  });
});

describe("SettingsScreen", () => {
  it("adds the home-indicator inset to its bottom padding and leaves the top to the header", async () => {
    await render(
      <SafeAreaInsetsContext.Provider value={ISLAND_INSETS}>
        <SettingsScreen
          sections={[{ title: "Account", items: [{ type: "navigate", label: "Edit profile", onPress: () => {} }] }]}
        />
      </SafeAreaInsetsContext.Provider>,
    );

    const content = StyleSheet.flatten(screen.getByTestId("settings-screen").props.contentContainerStyle) as Record<string, number>;
    expect(content.paddingBottom).toBeGreaterThanOrEqual(34);
    expect(content.paddingTop).toBeLessThan(59);
  });

  it("takes the top too when told it has no header", async () => {
    await render(
      <SafeAreaInsetsContext.Provider value={ISLAND_INSETS}>
        <SettingsScreen edges={["top", "bottom"]} sections={[]} />
      </SafeAreaInsetsContext.Provider>,
    );

    const content = StyleSheet.flatten(screen.getByTestId("settings-screen").props.contentContainerStyle) as Record<string, number>;
    expect(content.paddingTop).toBeGreaterThanOrEqual(59);
  });

  describe("select rows", () => {
    it("draws the options as a kit radio group with the selected one checked", async () => {
      const onSelect = jest.fn();
      await render(
        <SettingsScreen
          sections={[
            {
              title: "Streaming quality",
              items: [
                {
                  type: "select",
                  label: "Quality",
                  options: [
                    { value: "low", label: "Low" },
                    { value: "high", label: "High" },
                  ],
                  selectedValue: "high",
                  onSelect,
                },
              ],
            },
          ]}
        />,
      );

      const radios = screen.getAllByRole("radio");
      expect(radios).toHaveLength(2);
      expect(screen.getByRole("radio", { name: "High" }).props.accessibilityState).toEqual(
        expect.objectContaining({ checked: true }),
      );
      await fireEvent.press(screen.getByText("Low"));
      expect(onSelect).toHaveBeenCalledWith("low");
    });
  });
});

describe("PricingScreen", () => {
  it("puts the bottom inset on its content and leaves the top to the header by default", async () => {
    await expectBottomInsetOnContent(<PricingScreen plans={[{ name: "Free", price: "$0", features: [], onSelect: () => {} }]} />, "pricing-screen");
  });

  it("takes the top too when told it has no header", async () => {
    await expectTopInsetWhenHeaderless(<PricingScreen edges={["top", "bottom"]} plans={[{ name: "Free", price: "$0", features: [], onSelect: () => {} }]} />, "pricing-screen");
  });
});

describe("CardGridScreen", () => {
  const row = (label: string) => <Text>{label}</Text>;
  it("puts the bottom inset on its content and leaves the top to the header by default", async () => {
    await expectBottomInsetOnContent(<CardGridScreen data={["a"]} renderCard={row} keyExtractor={(x) => x} />, "card-grid-list");
  });

  it("takes the top too when told it has no header", async () => {
    await expectTopInsetWhenHeaderless(<CardGridScreen edges={["top", "bottom"]} data={["a"]} renderCard={row} keyExtractor={(x) => x} />, "card-grid-screen");
  });

  it("keeps its header mounted when the category changes, so the chip rail keeps its place", async () => {
    const onMount = jest.fn();
    const grid = (selectedCategory: string) => (
      <CardGridScreen
        data={["a"]}
        renderCard={row}
        keyExtractor={(x) => x}
        categories={[
          { key: "all", label: "All" },
          { key: "home", label: "Home" },
        ]}
        selectedCategory={selectedCategory}
        onCategoryChange={jest.fn()}
        header={<MountProbe onMount={onMount} />}
      />
    );
    const view = await render(grid("all"));
    await view.rerender(grid("home"));
    expect(onMount).toHaveBeenCalledTimes(1);
  });

  describe("controls", () => {
    it("renders categories as radio chips and pressable cards as buttons", async () => {
      const onCategoryChange = jest.fn();
      await render(
        <CardGridScreen
          data={["a"]}
          renderCard={(x) => <Text>{x}</Text>}
          keyExtractor={(x) => x}
          categories={[
            { key: "all", label: "All" },
            { key: "home", label: "Home" },
          ]}
          selectedCategory="all"
          onCategoryChange={onCategoryChange}
          onCardPress={jest.fn()}
          cardAccessibilityLabel={(x) => `Card ${x}`}
        />,
      );

      expect(screen.getAllByRole("radio")).toHaveLength(2);
      await fireEvent.press(screen.getByText("Home"));
      expect(onCategoryChange).toHaveBeenCalledWith("home");
      expect(screen.getByRole("button", { name: "Card a" })).toBeTruthy();
    });
  });
});

describe("SearchResultsScreen", () => {
  const row = (label: string) => <Text>{label}</Text>;

  it("keeps its header mounted while the search field is typed in, so the field keeps focus", async () => {
    const onMount = jest.fn();
    await render(
      <SearchResultsScreen
        data={["a"]}
        renderItem={row}
        keyExtractor={(x) => x}
        searchPlaceholder="Search articles"
        header={<MountProbe onMount={onMount} />}
      />,
    );

    await fireEvent.changeText(screen.getByPlaceholderText("Search articles"), "k");
    await fireEvent.changeText(screen.getByPlaceholderText("Search articles"), "ke");
    expect(onMount).toHaveBeenCalledTimes(1);
  });

  it("counts one result in the singular", async () => {
    const { rerender } = await render(
      <SearchResultsScreen data={["a"]} renderItem={row} keyExtractor={(x) => x} />,
    );
    expect(screen.getByText("1 result")).toBeTruthy();

    await rerender(<SearchResultsScreen data={["a", "b"]} renderItem={row} keyExtractor={(x) => x} />);
    expect(screen.getByText("2 results")).toBeTruthy();

    await rerender(
      <SearchResultsScreen
        data={["a"]}
        renderItem={row}
        keyExtractor={(x) => x}
        resultLabel="matches"
        resultLabelSingular="match"
      />,
    );
    expect(screen.getByText("1 match")).toBeTruthy();
  });

  it("puts the bottom inset on its content and leaves the top to the header by default", async () => {
    await expectBottomInsetOnContent(<SearchResultsScreen data={["a"]} renderItem={row} keyExtractor={(x) => x} />, "search-list");
  });

  it("takes the top too when told it has no header", async () => {
    await expectTopInsetWhenHeaderless(<SearchResultsScreen edges={["top", "bottom"]} data={["a"]} renderItem={row} keyExtractor={(x) => x} />, "search-screen");
  });

  describe("controls", () => {
    const row = (label: string) => <Text>{label}</Text>;

    it("renders filters as radio chips and names the layout toggles", async () => {
      const onFilterPress = jest.fn();
      const onViewModeChange = jest.fn();
      await render(
        <SearchResultsScreen
          data={["a"]}
          renderItem={row}
          keyExtractor={(x) => x}
          filters={[
            { key: "all", label: "All", active: true },
            { key: "article", label: "Articles", active: false },
          ]}
          onFilterPress={onFilterPress}
          viewMode="list"
          onViewModeChange={onViewModeChange}
          sortOptions={[
            { key: "relevance", label: "Relevance" },
            { key: "title", label: "Title" },
          ]}
          selectedSort="relevance"
          onSortChange={jest.fn()}
        />,
      );

      expect(screen.getAllByRole("radio").length).toBeGreaterThanOrEqual(2);
      await fireEvent.press(screen.getByText("Articles"));
      expect(onFilterPress).toHaveBeenCalledWith(expect.objectContaining({ key: "article" }));

      await fireEvent.press(screen.getByLabelText("Grid"));
      expect(onViewModeChange).toHaveBeenCalledWith("grid");

      // Sort is a menu trigger, not a control that cycles on tap.
      expect(screen.getByLabelText("Sort by")).toBeTruthy();
    });
  });
});

describe("NotificationListScreen", () => {
  const item = { id: "n1", icon: "bell" as const, title: "Welcome", body: "Hi", timestamp: new Date(0), read: false };
  it("puts the bottom inset on its content and leaves the top to the header by default", async () => {
    await expectBottomInsetOnContent(<NotificationListScreen notifications={[item]} />, "notifications-list");
  });

  it("takes the top too when told it has no header", async () => {
    await expectTopInsetWhenHeaderless(<NotificationListScreen edges={["top", "bottom"]} notifications={[item]} />, "notifications-screen");
  });
});

describe("ChatScreen", () => {
  it("names the send button and disables it until there is text", async () => {
    const onSend = jest.fn();
    await render(<ChatScreen messages={[]} onSend={onSend} />);

    const send = screen.getByRole("button", { name: "Send message" });
    expect(send.props.accessibilityState).toEqual(expect.objectContaining({ disabled: true }));

    await fireEvent.changeText(screen.getByPlaceholderText("Message"), "Hello");
    await fireEvent.press(screen.getByRole("button", { name: "Send message" }));
    expect(onSend).toHaveBeenCalledWith("Hello");
  });
});
