/**
 * A toggle's label holds 4.5:1 with an app's own `primary`, on every surface it
 * sits on. The real theme store, no mock: a brand color reaches the controls as
 * `setColors` sends it.
 */
import React from "react";
import { StyleSheet, Text } from "react-native";
import { cleanup, render, screen } from "@testing-library/react-native";

import { colors, resolveRawColor } from "../../constants/colors";
import { contrastRatio, mix, parseRgb } from "../../lib/colorContrast";
import { useThemeStore } from "../../state/themeStore";
import { TextColorContext } from "../StyledText.context";
import { Toggle } from "../Toggle";
import { ToggleGroup, ToggleGroupItem } from "../ToggleGroup";

jest.mock("../../lib/haptics", () => ({ hapticLight: jest.fn(), hapticSelection: jest.fn(), hapticPress: jest.fn() }));

const SCHEMES = ["light", "dark"] as const;
/** Light, middle and dark brand colors, and the two hardest to put a label on. */
const BRANDS = ["#FFD60A", "#FF6B35", "#0EA5E9", "#1E8796", "#E10F87", "#1F5E3B", "#1B2A6B"];
const CASES = SCHEMES.flatMap((scheme) => BRANDS.map((brand) => [scheme, brand] as const));

function Ink() {
  return <Text testID="ink">{String(React.use(TextColorContext))}</Text>;
}
const ink = () => String(screen.getByTestId("ink").props.children);

function setBrand(scheme: "light" | "dark", primary?: string) {
  const { setColors } = useThemeStore.getState();
  setColors(primary ? { light: { primary }, dark: { primary } } : {});
  useThemeStore.setState({ userTheme: scheme, systemTheme: scheme });
}

/** The least contrast of `color` over the surfaces, each under `tint` of the brand. */
function worst(color: string, scheme: "light" | "dark", brand: string, tint: number) {
  const rgb = (value: string) => parseRgb(resolveRawColor(value, scheme, "standard"))!;
  const { background, card, popover } = colors[scheme].colors;
  return Math.min(
    ...[background, card, popover].map((surface) => contrastRatio(rgb(color), mix(rgb(surface), rgb(brand), tint))),
  );
}

afterEach(async () => {
  await cleanup();
  useThemeStore.getState().setColors({});
  useThemeStore.setState({ userTheme: "system", systemTheme: "light" });
});

const toggle = (props: Partial<React.ComponentProps<typeof Toggle>>) =>
  render(
    <Toggle pressed={false} onPressedChange={() => {}} testID="toggle" {...props}>
      <Ink />
    </Toggle>,
  );
const group = (variant: "outline" | "chip" | "default") =>
  render(
    <ToggleGroup type="single" variant={variant} value="a" onValueChange={() => {}}>
      <ToggleGroupItem value="a" testID="toggle">
        <Ink />
      </ToggleGroupItem>
    </ToggleGroup>,
  );

describe.each(CASES)("%s, primary %s", (scheme, brand) => {
  beforeEach(() => setBrand(scheme, brand));

  it("an outline toggle that is off", async () => {
    await toggle({ variant: "outline" });
    expect(worst(ink(), scheme, brand, 0)).toBeGreaterThanOrEqual(4.5);
  });

  it("a default toggle that is on", async () => {
    await toggle({ pressed: true });
    expect(worst(ink(), scheme, brand, 0.1)).toBeGreaterThanOrEqual(4.5);
  });

  it("an outline toggle that is on", async () => {
    await toggle({ variant: "outline", pressed: true });
    expect(worst(ink(), scheme, brand, 1)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(["outline", "chip"] as const)("a selected %s group item", async (variant) => {
    await group(variant);
    expect(worst(ink(), scheme, brand, 1)).toBeGreaterThanOrEqual(4.5);
  });
});

describe.each(SCHEMES)("the kit's own colors, %s", (scheme) => {
  beforeEach(() => setBrand(scheme));

  it("a label that reads keeps its token, so nothing moves", async () => {
    const { primary, foreground, background } = colors[scheme].colors;
    await toggle({ variant: "outline" });
    expect(ink()).toBe(primary);
    await cleanup();
    await toggle({ pressed: true });
    expect(ink()).toBe(primary);
    await cleanup();
    await group("chip");
    expect([foreground, background]).toContain(ink());
  });
});

it("a brand color that reads is the label, and one that does not keeps its hue", async () => {
  setBrand("light", "#1F5E3B");
  await toggle({ variant: "outline" });
  expect(ink()).toBe("#1F5E3B");
  await cleanup();
  setBrand("light", "#FF6B35");
  await toggle({ variant: "outline" });
  const [r, g, b] = parseRgb(ink())!;
  expect(r).toBeGreaterThan(g);
  expect(g).toBeGreaterThan(b);
  // The edge keeps the brand's own color.
  expect(StyleSheet.flatten(screen.getByTestId("toggle").props.style).borderColor).toBe("#FF6B35");
});

it("reads on a white page and a black card at once, where black and white each fail on one", async () => {
  useThemeStore.getState().setColors({ light: { primary: "#222222", foreground: "#000000", card: "#000000" } });
  await toggle({ variant: "outline" });
  const label = parseRgb(ink())!;
  expect(contrastRatio(label, [0, 0, 0])).toBeGreaterThanOrEqual(4.5);
  expect(contrastRatio(label, [255, 255, 255])).toBeGreaterThanOrEqual(4.5);
});
