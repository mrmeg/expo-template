/** The microphone in a text field, on web. */
import "./forceWebPlatform";
import "@/test/mockTheme";

import React from "react";
import { StyleSheet } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import type { RecognizerEvents } from "../../lib/dictation";
import { TextInput } from "../TextInput";

jest.mock("../Icon", () => ({ ...jest.requireActual("../Icon"), Icon: () => null }));
const mockHydrated = jest.fn(() => true);
jest.mock("../../hooks/useHydrated", () => ({ useHydrated: () => mockHydrated() }));
jest.mock("../../internal/dictation/availability", () => ({ hasRecognizer: () => true, hasRecorder: () => false }));
let mockHeard: RecognizerEvents;
jest.mock("../../internal/dictation/loadEngine", () => ({
  loadDictationEngine: async () => ({
    createDictation: jest.requireActual("../../lib/dictation").createDictation,
    DictationConsentSheet: () => null,
    recognizer: { start: async (_context: unknown, events: RecognizerEvents) => { mockHeard = events; return { route: "device", stop() {}, abort() {} }; } },
    recorder: null,
  }),
}));
const settle = () => act(async () => { for (let n = 0; n < 5; n += 1) await new Promise((resolve) => setImmediate(resolve)); });

// The caret is set on the DOM element a frame later; there is none here.
beforeAll(() => { globalThis.requestAnimationFrame = () => 0; });

it("is not in the server's HTML: the button comes once the page is live", async () => {
  mockHydrated.mockReturnValue(false);
  const view = await render(<TextInput label="Title" dictation />);
  await settle();
  expect(screen.queryByTestId("dictation-button")).toBeNull();
  mockHydrated.mockReturnValue(true);
  await view.rerender(<TextInput label="Title" dictation />);
  await settle();
  expect(screen.getByRole("button", { name: "Dictate" })).toBeTruthy();
});

it("types final words after what is there, and keeps the clear button beside it", async () => {
  const onChangeText = jest.fn();
  await render(<TextInput label="Title" dictation clearable value="Buy" onChangeText={onChangeText} />);
  await settle();
  expect(screen.getByRole("button", { name: "Clear input" })).toBeTruthy();
  await fireEvent.press(screen.getByRole("button", { name: "Dictate" }));
  await settle();
  expect(screen.getByText("Listening")).toBeTruthy();
  await act(async () => mockHeard.onFinal("milk"));
  expect(onChangeText).toHaveBeenCalledWith("Buy milk");
});

it("keeps both of two sentences that come at once, before the app's value has the first", async () => {
  function Field() {
    const [value, setValue] = React.useState("Buy");
    return <TextInput label="Title" dictation value={value} onChangeText={setValue} />;
  }
  await render(<Field />);
  await settle();
  await fireEvent.press(screen.getByRole("button", { name: "Dictate" }));
  await settle();
  await act(async () => { mockHeard.onFinal("milk"); mockHeard.onFinal("and eggs"); });
  expect(screen.getByLabelText("Title").props.value).toBe("Buy milk and eggs");
});

it("leaves a field's own padding alone", async () => {
  await render(<TextInput label="Title" style={{ paddingVertical: 20 }} />);
  const style = StyleSheet.flatten(screen.getByLabelText("Title").props.style);
  expect(style.paddingVertical).toBe(20);
  expect(style).not.toHaveProperty("paddingTop");
  expect(style).not.toHaveProperty("paddingBottom");
});
