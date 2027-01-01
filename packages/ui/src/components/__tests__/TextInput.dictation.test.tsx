/** The microphone in a text field, on native (Jest runs as iOS). What listens is faked; the field and the question are real. */
import "@/test/mockTheme";

import React, { useState } from "react";
import { AppState, Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import type { DictationRecognizer, DictationRecorder, RecognizerEvents } from "../../lib/dictation";
import { readDictationConsent, resetDictationConsent, saveDictationConsent } from "../../lib/dictationConsent";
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
const mockLoad = jest.fn<Promise<void> | void, []>();
jest.mock("../../internal/dictation/loadEngine", () => ({
  loadDictationEngine: async () => {
    await mockLoad();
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

  it("follows a caret the person moves between two sentences", async () => {
    const onChange = jest.fn();
    await render(<Controlled initial="Buy" onChange={onChange} testID="field" />);
    await settle();
    await press("Dictate");
    const clock = jest.spyOn(Date, "now");
    await act(async () => mockHeard.onFinal("milk"));
    // The phone's own echo of the new text is not the person.
    await fireEvent(screen.getByTestId("field"), "selectionChange", { start: 0, end: 0 });
    await act(async () => mockHeard.onFinal("and eggs"));
    expect(onChange).toHaveBeenLastCalledWith("Buy milk and eggs");
    clock.mockReturnValue(Date.now() + 1_000);
    await fireEvent(screen.getByTestId("field"), "selectionChange", { start: 3, end: 3 });
    await act(async () => mockHeard.onFinal("oat"));
    expect(onChange).toHaveBeenLastCalledWith("Buy oat milk and eggs");
    clock.mockRestore();
  });

  it("follows one moved right after the words went in", async () => {
    const onChange = jest.fn();
    await render(<Controlled initial="Buy and cook" onChange={onChange} testID="field" />);
    await settle();
    await press("Dictate");
    await act(async () => mockHeard.onFinal("milk"));
    await fireEvent(screen.getByTestId("field"), "selectionChange", { start: 3, end: 3 });
    await act(async () => mockHeard.onFinal("oat"));
    expect(onChange).toHaveBeenLastCalledWith("Buy oat and cook milk");
  });

  it("counts an emoji as iOS does, one character", async () => {
    const onChange = jest.fn();
    await render(<Controlled initial="🥛👨‍👩‍👧 today" onChange={onChange} testID="field" />);
    await settle();
    await fireEvent(screen.getByTestId("field"), "selectionChange", { start: 2, end: 2 });
    await press("Dictate");
    await act(async () => mockHeard.onFinal("milk"));
    expect(onChange).toHaveBeenLastCalledWith("🥛👨‍👩‍👧 milk today");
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

describe("before the microphone is open", () => {
  /** An engine, a permission or a question that takes its time. */
  const held = () => {
    let release!: () => void;
    return { until: new Promise<void>((resolve) => { release = resolve; }), release: async () => { await act(async () => release()); await settle(); } };
  };
  const toBackground = async () => {
    const listener = jest.mocked(AppState.addEventListener).mock.calls.at(-1)![1];
    await act(async () => listener("background"));
  };
  beforeEach(() => { jest.spyOn(AppState, "addEventListener"); });

  it.each(["disabled", "its service changed", "in the background", "pressed again"])("nothing is recorded when, while the engine loads, the field is %s", async (how) => {
    mockHas.recognizer = false;
    await saveDictationConsent("Example", true);
    const engine = held();
    mockLoad.mockReturnValueOnce(engine.until);
    const view = await render(<Controlled transcribe={transcribe} />);
    await settle();
    await press("Dictate");
    if (how === "disabled") await view.rerender(<Controlled transcribe={transcribe} editable={false} />);
    if (how === "its service changed") await view.rerender(<Controlled transcribe={{ ...transcribe, service: "Other" }} />);
    if (how === "in the background") await toBackground();
    if (how === "pressed again") await press("Stop dictating");
    await engine.release();
    expect(mockRecorder.start).not.toHaveBeenCalled();
    await view.rerender(<Controlled transcribe={transcribe} />);
    await settle();
    await press("Dictate");
    expect(mockRecorder.start).toHaveBeenCalledTimes(1);
  });

  it("a second press calls it off, also before the first one is drawn", async () => {
    await render(<Controlled />);
    await settle();
    const button = screen.getByRole("button", { name: "Dictate" });
    await act(async () => { button.props.onClick({}); button.props.onClick({}); });
    await settle();
    expect(mockRecognizer.start).not.toHaveBeenCalled();

    const permission = held();
    jest.mocked(mockRecognizer.start).mockImplementationOnce(async () => { await permission.until; return mockSession; });
    await press("Dictate");
    await press("Stop dictating");
    await permission.release();
    expect(mockRecognizer.start).toHaveBeenCalledTimes(1);
    expect(mockSession.abort).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Dictate" })).toBeTruthy();
  });

  it("Android's own question, which hides the app, does not call it off", async () => {
    const os = jest.replaceProperty(Platform, "OS", "android");
    try {
      const permission = held();
      jest.mocked(mockRecognizer.start).mockImplementationOnce(async () => { await permission.until; return mockSession; });
      await render(<Controlled />);
      await settle();
      await press("Dictate");
      await toBackground();
      await permission.release();
      expect(mockSession.abort).not.toHaveBeenCalled();
      expect(screen.getByText("Listening")).toBeTruthy();
    } finally {
      os.restore();
    }
  });

  it("a question still on its way is not asked once called off, nor in place of the next one", async () => {
    mockHas.recognizer = false;
    await render(<Controlled transcribe={transcribe} />);
    await settle();
    const storage = held();
    jest.mocked(AsyncStorage.getItem).mockImplementationOnce(async () => { await storage.until; return null; });
    await press("Dictate");
    await press("Stop dictating");
    await storage.release();
    expect(screen.queryByText("Send your voice to Example?")).toBeNull();
    await press("Dictate");
    await answer("Allow");
    expect(mockRecorder.start).toHaveBeenCalledTimes(1);
  });

  it("another field that takes over takes the first one's question with it", async () => {
    mockHas.recognizer = false;
    await render(<><Controlled label="One" transcribe={transcribe} /><Controlled label="Two" transcribe={{ ...transcribe, service: "Other" }} /></>);
    await settle();
    const storage = held();
    jest.mocked(AsyncStorage.getItem).mockImplementationOnce(async () => { await storage.until; return null; });
    const [one, two] = screen.getAllByRole("button", { name: "Dictate" });
    await fireEvent.press(one!);
    await settle();
    await fireEvent.press(two!);
    await settle();
    await storage.release();
    expect(screen.queryByText("Send your voice to Example?")).toBeNull();
    expect(screen.getByText("Send your voice to Other?")).toBeTruthy();
    await answer("Allow");
    expect(mockRecorder.start).toHaveBeenCalledTimes(1);
  });

  it("the question goes with the field's button, and saves no answer", async () => {
    mockHas.recognizer = false;
    const view = await render(<Controlled transcribe={transcribe} />);
    await settle();
    await press("Dictate");
    expect(screen.getByText("Send your voice to Example?")).toBeTruthy();
    await view.rerender(<Controlled transcribe={transcribe} editable={false} />);
    await settle();
    // The sheet's closing is the native host's; an answer it still gives counts for nothing.
    await answer("Allow");
    expect(await readDictationConsent("Example")).toBeUndefined();
    expect(mockRecorder.start).not.toHaveBeenCalled();
    await view.rerender(<Controlled transcribe={transcribe} />);
    await settle();
    await press("Dictate");
    await answer("Allow");
    expect(mockRecorder.start).toHaveBeenCalledTimes(1);
  });
});

describe("a recording sent to a service", () => {
  beforeEach(() => { mockHas.recognizer = false; });

  it.each([[30, "for 30 days."], [1, "for 1 day."], [undefined, null]])("says how long the app keeps the text, only if it does: %s", async (textKeptDays, said) => {
    await render(<Controlled transcribe={{ ...transcribe, textKeptDays }} />);
    await settle();
    await press("Dictate");
    expect(screen.getByText(/sent to Example/)).toBeTruthy();
    if (said) expect(screen.getByText(new RegExp(`The app keeps the text in its operations journal ${said}`))).toBeTruthy();
    else expect(screen.queryByText(/keeps the text/)).toBeNull();
  });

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

  it("the words of a finished recording still come when the app leaves the screen", async () => {
    const background = jest.spyOn(AppState, "addEventListener");
    const onChange = jest.fn();
    let answerText!: (text: string) => void;
    transcribe.transcribe.mockReturnValueOnce(new Promise((resolve) => { answerText = resolve; }));
    await saveDictationConsent("Example", true);
    await render(<Controlled transcribe={transcribe} onChange={onChange} />);
    await settle();
    await press("Dictate");
    await press("Stop dictating");
    await act(async () => background.mock.calls.at(-1)![1]("background"));
    await act(async () => answerText("Buy milk."));
    await settle();
    expect(onChange).toHaveBeenCalledWith("Buy milk.");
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
