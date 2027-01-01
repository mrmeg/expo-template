/** The microphone in a text field, on native (Jest runs as iOS). What listens is faked; the field and the question are real. */
import "@/test/mockTheme";

import React, { useState } from "react";
import { AppState } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import type { DictationRecognizer, DictationRecorder, RecognizerEvents } from "../../lib/dictation";
import { resetDictationConsent } from "../../lib/dictationConsent";
import { TextInput } from "../TextInput";

const mockHas = { recognizer: true, recorder: true };
jest.mock("../../internal/dictation/availability", () => ({
  hasRecognizer: () => mockHas.recognizer,
  hasRecorder: () => mockHas.recorder,
}));

let mockHeard: RecognizerEvents;
const mockSession = { route: "device", stop: jest.fn(), abort: jest.fn() };
const mockRecognizer: DictationRecognizer = { start: jest.fn(async (_context, events) => { mockHeard = events; return mockSession; }) };
const mockTake = { stop: jest.fn(async () => ({ audio: "AAAA", mimeType: "audio/mp4" })), cancel: jest.fn() };
const mockRecorder: DictationRecorder = { start: jest.fn(async () => mockTake) };
const mockLoad = jest.fn();
jest.mock("../../internal/dictation/loadEngine", () => ({
  loadDictationEngine: async () => {
    mockLoad();
    return {
      createDictation: jest.requireActual("../../lib/dictation").createDictation,
      DictationConsentSheet: jest.requireActual("../../internal/dictation/DictationConsentSheet").DictationConsentSheet,
      recognizer: mockRecognizer,
      recorder: mockRecorder,
    };
  },
}));

const settle = () => act(async () => { for (let n = 0; n < 5; n += 1) await new Promise((resolve) => setImmediate(resolve)); });
const press = async (name: string) => { await fireEvent.press(screen.getByRole("button", { name })); await settle(); };
/** In the sheet, whose native host takes no touches under Jest, so `fireEvent` refuses to press inside it. */
const answer = async (name: string) => { await act(async () => screen.getByRole("button", { name }).props.onClick({})); await settle(); };
const transcribe = { service: "Example", transcribe: jest.fn(async () => "Buy milk.") };

function Controlled({ initial = "", onChange, ...props }: { initial?: string; onChange?: (text: string) => void } & Partial<React.ComponentProps<typeof TextInput>>) {
  const [value, setValue] = useState(initial);
  return <TextInput label="Title" dictation value={value} onChangeText={(text) => { setValue(text); onChange?.(text); }} {...props} />;
}

beforeEach(async () => {
  jest.clearAllMocks();
  mockHas.recognizer = true;
  mockHas.recorder = true;
  await resetDictationConsent();
  await AsyncStorage.clear();
});

describe("where the button is", () => {
  it.each([
    ["not asked for", { dictation: undefined }],
    ["turned off", { dictation: false }],
    ["a password", { secureTextEntry: true }],
    ["disabled", { editable: false }],
    ["a number", { inputMode: "numeric" as const }],
    ["a phone keypad", { keyboardType: "phone-pad" as const }],
  ])("none on a field that is %s", async (_name, props) => {
    await render(<TextInput label="Title" dictation {...props} />);
    await settle();
    expect(screen.queryByTestId("dictation-button")).toBeNull();
  });

  it("none where nothing can hear, or where only a recording could and no one turns it into text", async () => {
    mockHas.recognizer = false;
    const view = await render(<TextInput label="Title" dictation />);
    await settle();
    expect(screen.queryByTestId("dictation-button")).toBeNull();
    await view.rerender(<TextInput label="Title" dictation transcribe={transcribe} />);
    await settle();
    expect(screen.getByRole("button", { name: "Dictate" })).toBeTruthy();
    expect(mockLoad).not.toHaveBeenCalled();
  });
});

describe("dictating", () => {
  it("shows words as they come, and types only the final ones", async () => {
    const onChange = jest.fn();
    await render(<Controlled initial="Buy" onChange={onChange} />);
    await settle();
    await press("Dictate");
    expect(screen.getByText("Listening")).toBeTruthy();
    await act(async () => mockHeard.onInterim("oat milk and"));
    expect(screen.getByText("oat milk and")).toBeTruthy();
    expect(onChange).not.toHaveBeenCalled();
    await act(async () => mockHeard.onFinal("oat milk"));
    await act(async () => mockHeard.onFinal("and eggs"));
    expect(onChange.mock.calls).toEqual([["Buy oat milk"], ["Buy oat milk and eggs"]]);
    await press("Stop dictating");
    await act(async () => mockHeard.onEnd());
    expect(screen.queryByTestId("dictation-note")).toBeNull();
    expect(screen.getByRole("button", { name: "Dictate" })).toBeTruthy();
  });

  it("types at the caret, and goes on from there", async () => {
    const onChange = jest.fn();
    await render(<Controlled initial="Buy milk" onChange={onChange} testID="field" />);
    await settle();
    await fireEvent(screen.getByTestId("field"), "selectionChange", { start: 3, end: 3 });
    await press("Dictate");
    await act(async () => mockHeard.onFinal("fresh"));
    await act(async () => mockHeard.onFinal("oat"));
    expect(onChange.mock.calls.at(-1)).toEqual(["Buy fresh oat milk"]);
  });

  it("keeps to the field's length", async () => {
    const onChange = jest.fn();
    await render(<Controlled initial="Buy" maxLength={8} onChange={onChange} />);
    await settle();
    await press("Dictate");
    await act(async () => mockHeard.onFinal("milk and eggs"));
    expect(onChange).toHaveBeenCalledWith("Buy milk");
  });

  it("says what went wrong in the field and to the app, until the next word is typed", async () => {
    const onDictationError = jest.fn();
    await render(<Controlled testID="field" onDictationError={onDictationError} />);
    await settle();
    (mockRecognizer.start as jest.Mock).mockRejectedValueOnce(Object.assign(new Error(), { name: "x" }));
    await press("Dictate");
    expect(screen.getByText("Dictation stopped. Try again.")).toBeTruthy();
    expect(onDictationError).toHaveBeenCalledWith(expect.objectContaining({ code: "failed" }));
    await fireEvent.changeText(screen.getByTestId("field"), "a");
    expect(screen.queryByTestId("dictation-note")).toBeNull();
  });

  it("stops when the field goes, is turned off, or the app leaves the screen", async () => {
    const background = jest.spyOn(AppState, "addEventListener");
    const view = await render(<Controlled />);
    await settle();
    await press("Dictate");
    await act(async () => mockHeard.onInterim("half"));
    await act(async () => background.mock.calls.at(-1)![1]("background"));
    expect(mockSession.abort).toHaveBeenCalledTimes(1);

    await press("Dictate");
    await view.rerender(<Controlled editable={false} />);
    expect(mockSession.abort).toHaveBeenCalledTimes(2);

    await view.rerender(<Controlled />);
    await settle();
    await press("Dictate");
    await view.unmount();
    expect(mockSession.abort).toHaveBeenCalledTimes(3);
  });
});

describe("a recording sent to a service", () => {
  beforeEach(() => { mockHas.recognizer = false; });

  it("names the service first; allowed once, it is not asked again", async () => {
    const onChange = jest.fn();
    await render(<Controlled transcribe={transcribe} onChange={onChange} />);
    await settle();
    await press("Dictate");
    expect(screen.getByText("Send your voice to Example?")).toBeTruthy();
    expect(screen.getByText(/is recorded, for a minute at most, and sent to Example/)).toBeTruthy();
    expect(mockRecorder.start).not.toHaveBeenCalled();
    await answer("Allow");
    expect(mockRecorder.start).toHaveBeenCalledTimes(1);
    await press("Stop dictating");
    expect(transcribe.transcribe).toHaveBeenCalledWith(expect.objectContaining({ audio: "AAAA", mimeType: "audio/mp4" }));
    expect(onChange).toHaveBeenCalledWith("Buy milk.");
    await press("Dictate");
    expect(mockRecorder.start).toHaveBeenCalledTimes(2);
  });

  it("refused, nothing is recorded and the button goes, here and in the next field", async () => {
    await render(<Controlled transcribe={transcribe} />);
    await settle();
    await press("Dictate");
    await answer("Not now");
    expect(mockRecorder.start).not.toHaveBeenCalled();
    expect(transcribe.transcribe).not.toHaveBeenCalled();
    expect(screen.queryByTestId("dictation-button")).toBeNull();
    await render(<Controlled transcribe={transcribe} />);
    await settle();
    expect(screen.queryByTestId("dictation-button")).toBeNull();
  });

  it("is dropped when the field's service changes or goes, and never reaches another", async () => {
    const other = { service: "Other", transcribe: jest.fn(async () => "no") };
    const view = await render(<Controlled transcribe={transcribe} />);
    await settle();
    for (const next of [other, undefined]) {
      await view.rerender(<Controlled transcribe={transcribe} />);
      await settle();
      await press("Dictate");
      if (screen.queryByText("Allow")) await answer("Allow");
      expect(screen.getByRole("button", { name: "Stop dictating" })).toBeTruthy();
      mockTake.cancel.mockClear();
      await view.rerender(<Controlled transcribe={next} />);
      await settle();
      expect(mockTake.cancel).toHaveBeenCalledTimes(1);
    }
    expect(other.transcribe).not.toHaveBeenCalled();
    expect(transcribe.transcribe).not.toHaveBeenCalled();
  });
});
