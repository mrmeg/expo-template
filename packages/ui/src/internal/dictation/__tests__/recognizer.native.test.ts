/** The phone's recogniser over a fake `expo-speech-recognition` module: what is asked, and when sound may leave the phone. */
import { Platform } from "react-native";
import { DictationError, type RecognizerContext, type RecognizerEvents } from "../../../lib/dictation";

type Listener = (event?: unknown) => void;
const mockListeners = new Map<string, Set<Listener>>();
const mockEmit = (name: string, event?: unknown) => [...(mockListeners.get(name) ?? [])].forEach((listener) => listener(event));
const mockGranted = { granted: true };
const mockSpeech = {
  supportsOnDeviceRecognition: jest.fn(() => true),
  isRecognitionAvailable: jest.fn(() => true),
  requestMicrophonePermissionsAsync: jest.fn(async () => mockGranted),
  getMicrophonePermissionsAsync: jest.fn(async () => mockGranted),
  requestSpeechRecognizerPermissionsAsync: jest.fn(async () => mockGranted),
  getSupportedLocales: jest.fn(async () => ({ locales: ["en-US", "de-DE"], installedLocales: ["en-US"] })),
  getDefaultRecognitionService: () => ({ packageName: "com.google.android.tts" }),
  androidTriggerOfflineModelDownload: jest.fn(async () => ({ status: "opened_dialog" })),
  start: jest.fn((_options: Record<string, unknown>) => mockEmit("start")),
  stop: jest.fn(),
  abort: jest.fn(() => mockEmit("end")),
  addListener: (name: string, listener: Listener) => {
    const all = mockListeners.get(name) ?? new Set();
    mockListeners.set(name, all.add(listener));
    return { remove: () => all.delete(listener) };
  },
};
jest.mock("../speechModule", () => ({ speechModule: () => mockSpeech }));

const mockAppState = {
  currentState: "active",
  listeners: new Set<(state: string) => void>(),
  addEventListener(_type: string, listener: (state: string) => void) {
    mockAppState.listeners.add(listener);
    return { remove: () => mockAppState.listeners.delete(listener) };
  },
};
const os = Platform.OS;
function load(platform: "ios" | "android", version = 35) {
  Object.defineProperty(Platform, "OS", { value: platform, configurable: true });
  Object.defineProperty(Platform, "Version", { value: version, configurable: true });
  let loaded!: typeof import("../recognizer.native");
  jest.isolateModules(() => {
    jest.doMock("react-native", () => ({ Platform: { OS: platform, Version: version }, AppState: mockAppState }));
    jest.doMock("../../../lib/dictation", () => ({ DictationError }));
    loaded = require("../recognizer.native");
    jest.dontMock("react-native");
  });
  return loaded.recognizer;
}
const events = () => ({ onInterim: jest.fn(), onFinal: jest.fn(), onEnd: jest.fn() }) satisfies RecognizerEvents;
const askConsent = jest.fn(async () => true);

beforeEach(() => {
  jest.clearAllMocks();
  mockListeners.clear();
  mockGranted.granted = true;
  mockAppState.currentState = "active";
  mockSpeech.supportsOnDeviceRecognition.mockReturnValue(true);
  mockSpeech.start.mockImplementation(() => mockEmit("start"));
  askConsent.mockResolvedValue(true);
});
afterAll(() => Object.defineProperty(Platform, "OS", { value: os, configurable: true }));

describe("iOS", () => {
  test("on the device it asks for the microphone only, and hands over words", async () => {
    const heard = events();
    const session = await load("ios").start({ locale: "en-US", askConsent, signal: new AbortController().signal }, heard);
    expect(mockSpeech.start).toHaveBeenCalledWith(expect.objectContaining({ lang: "en-US", requiresOnDeviceRecognition: true, continuous: true }));
    expect(mockSpeech.requestSpeechRecognizerPermissionsAsync).not.toHaveBeenCalled();
    expect(askConsent).not.toHaveBeenCalled();
    mockEmit("result", { isFinal: false, results: [{ transcript: "buy" }] });
    mockEmit("result", { isFinal: true, results: [{ transcript: "Buy milk" }] });
    expect(heard.onInterim).toHaveBeenCalledWith("buy");
    expect(heard.onFinal).toHaveBeenCalledWith("Buy milk");
    session!.stop();
    mockEmit("end");
    expect(heard.onEnd).toHaveBeenCalledWith(undefined, { restart: true });
    session!.abort();
    expect(mockSpeech.abort).not.toHaveBeenCalled();
  });

  test("a language it cannot do on the device goes to Apple only after Apple's own question, and a no ends it", async () => {
    mockSpeech.start.mockImplementationOnce(() => { mockEmit("error", { error: "not-allowed" }); mockEmit("end"); });
    const recognizer = load("ios");
    await recognizer.start({ locale: "eo", askConsent, signal: new AbortController().signal }, events());
    expect(mockSpeech.start.mock.calls.map(([options]) => options.requiresOnDeviceRecognition)).toEqual([true, false]);
    expect(mockSpeech.requestSpeechRecognizerPermissionsAsync.mock.invocationCallOrder[0])
      .toBeLessThan(mockSpeech.start.mock.invocationCallOrder[1]!);
    mockEmit("end");

    mockSpeech.requestSpeechRecognizerPermissionsAsync.mockResolvedValueOnce({ granted: false });
    await expect(recognizer.start({ locale: "eo", askConsent, signal: new AbortController().signal }, events())).rejects.toMatchObject({ code: "not_allowed" });
    expect(mockSpeech.start).toHaveBeenCalledTimes(2);
  });

  test("without the microphone nothing starts", async () => {
    mockGranted.granted = false;
    await expect(load("ios").start({ locale: "en-US", askConsent, signal: new AbortController().signal }, events())).rejects.toMatchObject({ code: "not_allowed" });
    expect(mockSpeech.start).not.toHaveBeenCalled();
  });

  test("a phone call ends it without an error; a lost connection may be tried again", async () => {
    const recognizer = load("ios");
    for (const [error, expected] of [
      ["interrupted", [undefined, { restart: false }]],
      ["no-speech", [undefined, { restart: true }]],
      ["network", [expect.objectContaining({ code: "network" }), { restart: true }]],
      ["something-new", [expect.objectContaining({ code: "failed" }), { restart: false }]],
    ] as const) {
      const heard = events();
      await recognizer.start({ locale: "en-US", askConsent, signal: new AbortController().signal }, heard);
      mockEmit("error", { error });
      mockEmit("end");
      expect(heard.onEnd.mock.calls).toEqual([expected]);
    }
  });

  test("a new session waits for the last one's end, and never hears its events", async () => {
    const recognizer = load("ios");
    const first = events();
    const session = await recognizer.start({ locale: "en-US", askConsent, signal: new AbortController().signal }, first);
    mockSpeech.abort.mockImplementationOnce(() => []);
    session!.abort();
    const second = events();
    const opening = recognizer.start({ locale: "en-US", askConsent, signal: new AbortController().signal }, second);
    await new Promise((resolve) => setImmediate(resolve));
    expect(mockSpeech.start).toHaveBeenCalledTimes(1);
    mockEmit("end");
    await opening;
    expect(mockSpeech.start).toHaveBeenCalledTimes(2);
    expect(second.onEnd).not.toHaveBeenCalled();
  });
});

test.each(["ios", "android"] as const)("%s: over before the system said it started, the microphone is closed", async (platform) => {
  mockSpeech.start.mockImplementation(() => {});
  const over = new AbortController();
  const opening = load(platform).start({ locale: "en-US", askConsent, signal: over.signal }, events());
  opening.catch(() => {});
  await new Promise((resolve) => setImmediate(resolve));
  expect(mockSpeech.start).toHaveBeenCalledTimes(1);
  over.abort();
  expect(mockSpeech.abort).toHaveBeenCalledTimes(1);
  await expect(opening).rejects.toMatchObject({ code: "failed" });
});

test.each(["ios", "android"] as const)("%s: over while a permission is being asked, the microphone is never opened", async (platform) => {
  const over = new AbortController();
  mockSpeech.requestMicrophonePermissionsAsync.mockImplementationOnce(async () => { over.abort(); return { granted: true }; });
  expect(await load(platform).start({ locale: "en-US", askConsent, signal: over.signal }, events())).toBeNull();
  expect(mockSpeech.start).not.toHaveBeenCalled();
});

test.each(["ios", "android"] as const)("%s: words the phone takes back are not kept", async (platform) => {
  const heard = events();
  await load(platform).start({ locale: "en-US", askConsent, signal: new AbortController().signal }, heard);
  mockEmit("result", { isFinal: false, results: [{ transcript: "noise" }] });
  mockEmit("result", { isFinal: false, results: [] });
  mockEmit("result", { isFinal: false, results: [{ transcript: "noise" }] });
  mockEmit("nomatch");
  expect(heard.onInterim.mock.calls).toEqual([["noise"], [""], ["noise"], [""]]);
});

describe("Android, whose permission question puts the app in the background", () => {
  const ask = () => {
    mockSpeech.requestMicrophonePermissionsAsync.mockImplementationOnce(async () => {
      mockAppState.currentState = "background";
      return { granted: true };
    });
    return load("android").start({ locale: "en-US", askConsent, signal: new AbortController().signal }, events());
  };
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  test("the microphone opens once the app is back", async () => {
    const opening = ask();
    await jest.advanceTimersByTimeAsync(200);
    expect(mockSpeech.start).not.toHaveBeenCalled();
    mockAppState.listeners.forEach((listener) => listener("active"));
    expect(await opening).toMatchObject({ route: "device" });
    expect(mockAppState.listeners.size).toBe(0);
  });

  test("and never when the person left instead", async () => {
    const opening = ask();
    await jest.advanceTimersByTimeAsync(1_000);
    expect(await opening).toBeNull();
    expect(mockSpeech.start).not.toHaveBeenCalled();
  });
});

test("a region nobody lists is recognised as the language's nearest, on the phone", async () => {
  await load("ios").start({ locale: "en-001", askConsent, signal: new AbortController().signal }, events());
  mockEmit("end");
  await load("android").start({ locale: "en-DE", askConsent, signal: new AbortController().signal }, events());
  expect(mockSpeech.start.mock.calls.map(([{ lang, requiresOnDeviceRecognition }]) => [lang, requiresOnDeviceRecognition])).toEqual([["en-US", true], ["en-US", true]]);
  expect(mockSpeech.requestSpeechRecognizerPermissionsAsync).not.toHaveBeenCalled();
  expect(askConsent).not.toHaveBeenCalled();
});

describe("going on after a pause", () => {
  const again = (route: string): RecognizerContext => ({ locale: "en-US", askConsent, signal: new AbortController().signal, route });

  test("Android stays on the phone, without looking again, even where the look would fail", async () => {
    mockSpeech.getSupportedLocales.mockRejectedValue(new Error("busy"));
    await load("android").start(again("device"), events());
    expect(mockSpeech.start).toHaveBeenCalledWith(expect.objectContaining({ requiresOnDeviceRecognition: true }));
    expect(askConsent).not.toHaveBeenCalled();
    mockSpeech.getSupportedLocales.mockResolvedValue({ locales: ["en-US", "de-DE"], installedLocales: ["en-US"] });
  });

  test("iOS ends with an error before it turns to Apple", async () => {
    mockSpeech.start.mockImplementationOnce(() => { mockEmit("error", { error: "not-allowed" }); mockEmit("end"); });
    await expect(load("ios").start(again("device"), events())).rejects.toMatchObject({ code: "not_allowed" });
    expect(mockSpeech.start).toHaveBeenCalledTimes(1);
    expect(mockSpeech.requestSpeechRecognizerPermissionsAsync).not.toHaveBeenCalled();
  });
});

describe("Android", () => {
  test("with the language on the phone it stays there, unasked", async () => {
    await load("android").start({ locale: "en-US", askConsent, signal: new AbortController().signal }, events());
    expect(mockSpeech.start).toHaveBeenCalledWith(expect.objectContaining({ requiresOnDeviceRecognition: true, continuous: true }));
    expect(askConsent).not.toHaveBeenCalled();
  });

  test("a language that is not there yet is fetched first; only after that does it ask to send sound away", async () => {
    const recognizer = load("android");
    await expect(recognizer.start({ locale: "de-DE", askConsent, signal: new AbortController().signal }, events())).rejects.toMatchObject({ code: "model_downloading" });
    expect(mockSpeech.start).not.toHaveBeenCalled();
    askConsent.mockResolvedValueOnce(false);
    expect(await recognizer.start({ locale: "de-DE", askConsent, signal: new AbortController().signal }, events())).toBeNull();
    expect(askConsent).toHaveBeenCalledWith("Google");
    expect(mockSpeech.start).not.toHaveBeenCalled();
    await recognizer.start({ locale: "de-DE", askConsent, signal: new AbortController().signal }, events());
    expect(mockSpeech.start).toHaveBeenCalledWith(expect.objectContaining({ requiresOnDeviceRecognition: false }));
  });

  test("before Android 13 there is no recognition on the device, so it asks", async () => {
    await load("android", 32).start({ locale: "en-US", askConsent, signal: new AbortController().signal }, events());
    expect(askConsent).toHaveBeenCalledWith("Google");
    expect(mockSpeech.start).toHaveBeenCalledWith(expect.objectContaining({ requiresOnDeviceRecognition: false, continuous: false }));
  });
});
