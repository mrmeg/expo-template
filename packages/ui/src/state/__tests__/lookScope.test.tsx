/**
 * `LookScope` switches the app's look off for a subtree: kit components
 * inside it render with the default look (Refined) or the look it is given,
 * whatever `applyLook` / `setColors` / `setShape` / `setTreatments` set for the
 * app. A sibling outside keeps the app's look. For example, a multi-tenant
 * storefront screen can carry its own theme, which a `ThemeColorScope` inside
 * the scope then applies.
 */

import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { render, screen } from "@testing-library/react-native";

import { Button } from "../../components/Button";
import { Card, CardContent } from "../../components/Card";
import { StyledText } from "../../components/StyledText";
import { colors } from "../../constants/colors";
import { spacing } from "../../constants/spacing";
import { useShape } from "../../hooks/useShape";
import { useTheme } from "../../hooks/useTheme";
import { useTreatment } from "../../hooks/useTreatment";
import { LookScope } from "../lookScope";
import { applyLook, classicLook, refinedLook, type Look } from "../looks";
import { ThemeColorScope } from "../themeColorScope";
import { useThemeStore } from "../themeStore";

const flat = (node: { props: { style?: unknown } }) =>
  StyleSheet.flatten(node.props.style as never) as Record<string, unknown>;

/** What a component reads from the look, rendered as plain props for the assertions. */
function Probe({ testID }: { testID: string }) {
  const { theme } = useTheme();
  const button = useShape("button");
  const elevation = useTreatment("elevation");
  return (
    <View
      testID={testID}
      accessibilityValue={{ text: JSON.stringify({ card: theme.colors.card, primary: theme.colors.primary, button: button?.borderRadius ?? null, elevation }) }}
    />
  );
}

function probe(testID: string): { card: string; primary: string; button: number | null; elevation: string } {
  return JSON.parse(screen.getByTestId(testID).props.accessibilityValue.text);
}

function cardStyle(label: string) {
  return flat(screen.getByText(label).parent!.parent!);
}

function buttonRadius(testID: string): number {
  // The drawn surface inside the Pressable carries the radius (shape slot `button`).
  const surface = screen
    .getByTestId(testID)
    .queryAll((node) => typeof node.type === "string" && flat(node).borderRadius !== undefined)[0];
  return flat(surface).borderRadius as number;
}

function fontFamily(label: string): unknown {
  return flat(screen.getByText(label)).fontFamily;
}

function Screen({ scope }: { scope?: Look }) {
  return (
    <View>
      <Probe testID="outside" />
      <Card><CardContent><Text>outside card</Text></CardContent></Card>
      <Button testID="outside-button" text="Outside" />
      <StyledText>outside text</StyledText>
      <LookScope look={scope}>
        <Probe testID="inside" />
        <Card><CardContent><Text>inside card</Text></CardContent></Card>
        <Button testID="inside-button" text="Inside" />
        <StyledText>inside text</StyledText>
      </LookScope>
    </View>
  );
}

beforeEach(() => {
  useThemeStore.setState({ userTheme: "light", systemTheme: "light", hasLoadedTheme: true });
});

afterEach(() => {
  applyLook(refinedLook);
  useThemeStore.setState({ userTheme: "system", systemTheme: "light" });
});

describe("LookScope", () => {
  it("renders the default look inside while the app's classic look holds outside", async () => {
    // The default look's text face, read before any look is applied.
    await render(<StyledText>reference</StyledText>);
    const defaultFace = fontFamily("reference");
    await screen.unmount();

    applyLook(classicLook);
    await render(<Screen />);

    expect(probe("outside")).toEqual({
      card: classicLook.colors!.light!.card,
      primary: classicLook.colors!.light!.primary,
      button: 10,
      elevation: "layered",
    });
    expect(probe("inside")).toEqual({
      card: colors.light.colors.card,
      primary: colors.light.colors.primary,
      button: null,
      elevation: "hairline",
    });

    // The shapes: classic's 10 radius outside, the default 8 inside.
    expect(buttonRadius("outside-button")).toBe(10);
    expect(buttonRadius("inside-button")).toBe(spacing.radiusSm);

    // The card fill, and the default look's text face inside only.
    expect(cardStyle("outside card").backgroundColor).toBe(classicLook.colors!.light!.card);
    expect(cardStyle("inside card").backgroundColor).toBe(colors.light.colors.card);
    expect(fontFamily("inside text")).toBe(defaultFace);
    expect(fontFamily("outside text")).not.toBe(defaultFace);
  });

  it("ignores the app's own setColors / setShape / setTreatments too", async () => {
    const store = useThemeStore.getState();
    store.setColors({ light: { primary: "#123456" } });
    store.setShape({ button: { borderRadius: 3 } });
    store.setTreatments({ elevation: "layered" });

    await render(<Screen />);

    expect(probe("outside")).toMatchObject({ primary: "#123456", button: 3, elevation: "layered" });
    expect(probe("inside")).toMatchObject({ primary: colors.light.colors.primary, button: null, elevation: "hairline" });
    expect(buttonRadius("inside-button")).toBe(spacing.radiusSm);
  });

  it("renders a given look inside, whatever the app uses", async () => {
    await render(<Screen scope={classicLook} />);

    expect(probe("outside")).toMatchObject({ card: colors.light.colors.card, button: null });
    expect(probe("inside")).toMatchObject({ card: classicLook.colors!.light!.card, button: 10, elevation: "layered" });
    expect(buttonRadius("inside-button")).toBe(10);
    expect(buttonRadius("outside-button")).toBe(spacing.radiusSm);
  });

  it("follows the scheme: the look's dark palette in dark", async () => {
    useThemeStore.setState({ userTheme: "dark" });
    applyLook(classicLook);
    await render(<Screen />);

    expect(probe("outside").card).toBe(classicLook.colors!.dark!.card);
    expect(probe("inside").card).toBe(colors.dark.colors.card);
  });

  it("lets a ThemeColorScope inside it recolor the subtree, and drops one from above", async () => {
    applyLook(classicLook);
    await render(
      <ThemeColorScope colors={{ light: { card: "#AA0000" } }}>
        <Probe testID="above" />
        <LookScope>
          <Probe testID="scoped" />
          <ThemeColorScope colors={{ light: { primary: "#00AA00" } }}>
            <Probe testID="shop" />
          </ThemeColorScope>
        </LookScope>
      </ThemeColorScope>,
    );

    expect(probe("above").card).toBe("#AA0000");
    expect(probe("scoped")).toMatchObject({ card: colors.light.colors.card, primary: colors.light.colors.primary });
    expect(probe("shop")).toMatchObject({ card: colors.light.colors.card, primary: "#00AA00" });
  });

  it("leaves the app's theme untouched outside any scope (same object as before)", async () => {
    const seen: unknown[] = [];
    function Capture() {
      seen.push(useTheme().theme);
      return null;
    }
    await render(<Capture />);
    expect(seen[0]).toBe(colors.light);
  });
});
