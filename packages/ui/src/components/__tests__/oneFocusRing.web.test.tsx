/**
 * Keyboard focus shows one ring on web: the kit's. The browser draws its own
 * outline on the focused element unless a style takes its place, and a caller's
 * `boxShadow` must not take the kit's ring away and leave none.
 * `./forceWebPlatform` first, see that file.
 */
import "./forceWebPlatform";

import React from "react";
import { StyleSheet, View } from "react-native";
import type { TestInstance } from "test-renderer";
import { render, screen, fireEvent } from "@testing-library/react-native";
import { Button } from "../Button";
import { Checkbox } from "../Checkbox";
import { MediaControlButton } from "../MediaControlButton";
import { RadioGroup, RadioGroupItem } from "../RadioGroup";
import { Switch } from "../Switch";
import { StyledText } from "../StyledText";
import { Tabs, TabsList, TabsTrigger } from "../Tabs";
import { Toggle } from "../Toggle";

const keyboardFocus = { nativeEvent: { target: { matches: () => true } } };
const pointerFocus = { nativeEvent: { target: { matches: () => false } } };
const CALLER_SHADOW = { boxShadow: "0 1px 2px #000" };

const flat = (el: TestInstance) => (StyleSheet.flatten(el.props.style) ?? {}) as Record<string, unknown>;
const isRing = (style: Record<string, unknown>) =>
  String(style.boxShadow).startsWith("0 0 0 3px") && style.outlineColor === "transparent";
/** The control and everything it draws. */
const drawn = (el: TestInstance) => [el, ...el.queryAll(() => true)].map(flat);

// The ring is on a box inside the control, so the control hides the outline.
const RING_INSIDE = [
  ["Button", "button", (style?: object) => <Button text="Save" style={style} onPress={() => {}} />],
  ["Checkbox", "checkbox", (style?: object) => <Checkbox checked={false} onCheckedChange={() => {}} style={style} />],
  [
    "RadioGroupItem",
    "radio",
    (style?: object) => (
      <RadioGroup value="" onValueChange={() => {}}>
        <RadioGroupItem value="a" style={style} />
      </RadioGroup>
    ),
  ],
] as const;

// The ring is on the control itself, and its style replaces the outline.
const RING_ON_CONTROL = [
  ["Switch", "switch", (style?: object) => <Switch checked={false} onCheckedChange={() => {}} style={style} />],
  [
    "Toggle",
    // The role of the primitive Jest resolves; the browser's is a pressed button.
    "switch",
    (style?: object) => (
      <Toggle pressed={false} onPressedChange={() => {}} style={style}>
        <StyledText>Bold</StyledText>
      </Toggle>
    ),
  ],
  [
    "MediaControlButton",
    "button",
    (style?: object) => <MediaControlButton icon="play" accessibilityLabel="Play" onPress={() => {}} style={style} />,
  ],
  [
    "TabsTrigger",
    "tab",
    (style?: object) => (
      <Tabs value="a" onValueChange={() => {}}>
        <TabsList>
          <TabsTrigger value="a" style={style}>
            <StyledText>One</StyledText>
          </TabsTrigger>
        </TabsList>
      </Tabs>
    ),
  ],
] as const;

describe("one focus ring (web)", () => {
  // The controls animate on real frames: one still queued when the file ends
  // runs after Jest has torn it down, and fails the whole run.
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  it.each(RING_INSIDE)("%s hides the browser's outline only while it draws its own ring", async (_name, role, ui) => {
    await render(<View>{ui()}</View>);
    const control = () => screen.getByRole(role);
    expect(flat(control()).outlineStyle).toBeUndefined();

    await fireEvent(control(), "focus", pointerFocus);
    expect(flat(control()).outlineStyle).toBeUndefined();

    await fireEvent(control(), "focus", keyboardFocus);
    expect(flat(control()).outlineStyle).toBe("none");
    expect(drawn(control()).filter(isRing)).toHaveLength(1);

    await fireEvent(control(), "blur", {});
    expect(flat(control()).outlineStyle).toBeUndefined();
    expect(drawn(control()).filter(isRing)).toHaveLength(0);
  });

  it.each(RING_ON_CONTROL)("%s draws its ring where the browser's outline would be", async (_name, role, ui) => {
    await render(<View>{ui()}</View>);
    await fireEvent(screen.getByRole(role), "focus", keyboardFocus);
    expect(isRing(flat(screen.getByRole(role)))).toBe(true);
  });

  it.each([...RING_INSIDE, ...RING_ON_CONTROL])("%s keeps its ring when the caller sets a boxShadow", async (_name, role, ui) => {
    await render(<View>{ui(CALLER_SHADOW)}</View>);
    expect(drawn(screen.getByRole(role)).some((style) => style.boxShadow === CALLER_SHADOW.boxShadow)).toBe(true);
    await fireEvent(screen.getByRole(role), "focus", keyboardFocus);
    expect(drawn(screen.getByRole(role)).filter(isRing)).toHaveLength(1);
  });
});
