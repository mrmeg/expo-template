/**
 * `<UIProvider haptics>` is one setting for every control: the controls that
 * once called the ungated tap directly stay silent under `"off"`, and tap under
 * the default.
 */
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";

import { useFeedbackStore } from "../../state/feedbackStore";
import { RadioGroup } from "../RadioGroup";
import { Slider } from "../Slider";
import { TextInput } from "../TextInput";

const mockImpactAsync = jest.fn();
jest.mock("expo-haptics", () => ({
  impactAsync: (...args: unknown[]) => mockImpactAsync(...args),
  ImpactFeedbackStyle: { Light: "light" },
}));

jest.mock("../nativeSlider", () => {
  const { View } = require("react-native");
  return { NativeSlider: (props: object) => <View testID="native-slider" {...props} /> };
});

const noop = () => {};

const taps: [string, () => Promise<unknown>][] = [
  ["a RadioGroup item", async () => {
    await render(<RadioGroup value="a" onValueChange={noop}><RadioGroup.Item value="b" label="Bravo" testID="radio" /></RadioGroup>);
    return fireEvent.press(screen.getByRole("radio"));
  }],
  ["a RadioGroup label", async () => {
    await render(<RadioGroup value="a" onValueChange={noop}><RadioGroup.Item value="b" label="Bravo" /></RadioGroup>);
    return fireEvent.press(screen.getByText("Bravo"));
  }],
  ["a Slider step", async () => {
    await render(<Slider value={1} max={10} />);
    return fireEvent(screen.getByTestId("native-slider"), "onValueChange", 2);
  }],
  ["a TextInput's clear button", async () => {
    await render(<TextInput value="shoes" clearable onChangeText={noop} />);
    return fireEvent.press(screen.getByLabelText("Clear input"));
  }],
];

describe("controls that change a value", () => {
  beforeEach(() => mockImpactAsync.mockClear());
  afterAll(() => useFeedbackStore.setState({ haptics: "selection" }));

  it.each(taps)("%s taps under the default setting", async (_name, tap) => {
    useFeedbackStore.setState({ haptics: "selection" });
    await tap();
    expect(mockImpactAsync).toHaveBeenCalledTimes(1);
  });

  it.each(taps)("%s is silent when haptics are off", async (_name, tap) => {
    useFeedbackStore.setState({ haptics: "off" });
    await tap();
    expect(mockImpactAsync).not.toHaveBeenCalled();
  });
});
