/** A take on a phone: the file never outlives it. */
const mockDelete = jest.fn();
const mockRecording = {
  isRecording: true, uri: "file:///cache/take.m4a",
  prepareToRecordAsync: jest.fn(async () => {}), record: jest.fn(), stop: jest.fn(async () => {}), release: jest.fn(),
};
const mockAudio = {
  requestRecordingPermissionsAsync: jest.fn(async () => ({ granted: true })),
  setAudioModeAsync: jest.fn(async (_mode: unknown) => {}),
  AudioRecorder: function AudioRecorder() { return mockRecording; },
};
const mockRead = jest.fn(async () => "AAAA");
jest.mock("expo", () => ({ requireOptionalNativeModule: (name: string) => (name === "ExpoAudio" ? mockAudio : null) }));
jest.mock("expo-file-system", () => ({ File: function File(uri: string) { return { base64: mockRead, delete: () => mockDelete(uri) }; } }));

import { AppState } from "react-native";
import { recorder } from "../recorder.native";

const start = async () => (await recorder.start(new AbortController().signal))!;
const settle = () => new Promise((resolve) => setImmediate(resolve));
beforeEach(() => jest.clearAllMocks());
const gone = () => {
  expect(mockDelete).toHaveBeenCalledWith("file:///cache/take.m4a");
  expect(mockAudio.setAudioModeAsync).toHaveBeenLastCalledWith({ allowsRecording: false });
  expect(mockRecording.release).toHaveBeenCalledTimes(1);
};

it("hands over the sound and deletes the file", async () => {
  const take = await start();
  expect(await take.stop()).toEqual({ audio: "AAAA", mimeType: "audio/mp4" });
  gone();
});
it("deletes it when dropped, when it cannot be read, and when recording fails to start", async () => {
  (await start()).cancel();
  await settle();
  gone();
  jest.clearAllMocks();
  mockRead.mockRejectedValueOnce(new Error("unreadable"));
  await expect((await start()).stop()).rejects.toThrow("unreadable");
  gone();
  jest.clearAllMocks();
  mockRecording.record.mockImplementationOnce(() => { throw new Error("busy"); });
  await expect(start()).rejects.toThrow("busy");
  gone();
});
it("records nothing without the microphone", async () => {
  mockAudio.requestRecordingPermissionsAsync.mockResolvedValueOnce({ granted: false });
  await expect(start()).rejects.toMatchObject({ code: "not_allowed" });
  expect(mockRecording.record).not.toHaveBeenCalled();
});
it("records nothing when it is over before the microphone was allowed", async () => {
  const over = new AbortController();
  over.abort();
  expect(await recorder.start(over.signal)).toBeNull();
  expect(mockRecording.record).not.toHaveBeenCalled();
});
it.each(["called off", "left behind"])("records nothing when it is %s while getting ready", async (how) => {
  const over = new AbortController();
  const state = Object.getOwnPropertyDescriptor(AppState, "currentState")!;
  const appIs = (value: string) => Object.defineProperty(AppState, "currentState", { value, configurable: true });
  appIs("active");
  mockRecording.isRecording = false;
  mockRecording.prepareToRecordAsync.mockImplementationOnce(async () => {
    if (how === "called off") over.abort();
    else appIs("background");
  });
  expect(await recorder.start(over.signal)).toBeNull();
  expect(mockRecording.record).not.toHaveBeenCalled();
  gone();
  Object.defineProperty(AppState, "currentState", state);
  mockRecording.isRecording = true;
});
it("waits for the last take to close, which turns the audio mode off", async () => {
  const first = await start();
  let closed!: () => void;
  mockRecording.stop.mockImplementationOnce(() => new Promise((resolve) => { closed = resolve; }));
  const sent = first.stop();
  const second = start();
  await settle();
  expect(mockRecording.record).toHaveBeenCalledTimes(1);
  closed();
  await sent;
  const next = await second;
  expect(mockRecording.record).toHaveBeenCalledTimes(2);
  expect(mockAudio.setAudioModeAsync.mock.calls.map(([mode]) => (mode as { allowsRecording: boolean }).allowsRecording)).toEqual([true, false, true]);
  next!.cancel();
  await settle();
});
it("waits for one that was called off while getting ready, too", async () => {
  const over = new AbortController();
  let ready!: () => void;
  mockRecording.prepareToRecordAsync.mockImplementationOnce(() => new Promise((resolve) => { ready = () => resolve(); }));
  const first = recorder.start(over.signal);
  await settle();
  over.abort();
  const second = start();
  await settle();
  expect(mockRecording.prepareToRecordAsync).toHaveBeenCalledTimes(1);
  ready();
  expect(await first).toBeNull();
  const next = await second;
  expect(mockAudio.setAudioModeAsync.mock.calls.map(([mode]) => (mode as { allowsRecording: boolean }).allowsRecording)).toEqual([true, false, true]);
  expect(mockRecording.record).toHaveBeenCalledTimes(1);
  next!.cancel();
  await settle();
});
