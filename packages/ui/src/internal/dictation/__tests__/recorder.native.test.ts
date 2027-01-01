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

import { recorder } from "../recorder.native";

const settle = () => new Promise((resolve) => setImmediate(resolve));
beforeEach(() => jest.clearAllMocks());
const gone = () => {
  expect(mockDelete).toHaveBeenCalledWith("file:///cache/take.m4a");
  expect(mockAudio.setAudioModeAsync).toHaveBeenLastCalledWith({ allowsRecording: false });
  expect(mockRecording.release).toHaveBeenCalledTimes(1);
};

it("hands over the sound and deletes the file", async () => {
  const take = await recorder.start();
  expect(await take.stop()).toEqual({ audio: "AAAA", mimeType: "audio/mp4" });
  gone();
});
it("deletes it when dropped, when it cannot be read, and when recording fails to start", async () => {
  (await recorder.start()).cancel();
  await settle();
  gone();
  jest.clearAllMocks();
  mockRead.mockRejectedValueOnce(new Error("unreadable"));
  await expect((await recorder.start()).stop()).rejects.toThrow("unreadable");
  gone();
  jest.clearAllMocks();
  mockRecording.record.mockImplementationOnce(() => { throw new Error("busy"); });
  await expect(recorder.start()).rejects.toThrow("busy");
  gone();
});
it("records nothing without the microphone", async () => {
  mockAudio.requestRecordingPermissionsAsync.mockResolvedValueOnce({ granted: false });
  await expect(recorder.start()).rejects.toMatchObject({ code: "not_allowed" });
  expect(mockRecording.record).not.toHaveBeenCalled();
});
