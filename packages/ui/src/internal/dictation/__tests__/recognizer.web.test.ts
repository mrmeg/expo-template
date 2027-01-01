/** @jest-environment node */
/** The browser's recogniser over a fake Web Speech API. */
import type { RecognizerEvents } from "../../../lib/dictation";

const made: FakeRecognition[] = [];
class FakeRecognition {
  lang = "";
  continuous = false;
  interimResults = false;
  onstart: (() => void) | null = null;
  onend: (() => void) | null = null;
  onerror: ((event: { error: string }) => void) | null = null;
  onresult: ((event: unknown) => void) | null = null;
  constructor() { made.push(this); }
  start() { this.onstart?.(); }
  stop() {}
  abort = jest.fn();
}
class LocalRecognition extends FakeRecognition {
  static available = jest.fn(async () => "available");
  static install = jest.fn(async () => true);
}
Object.defineProperty(LocalRecognition.prototype, "processLocally", { value: false, writable: true });

const events = () => ({ onInterim: jest.fn(), onFinal: jest.fn(), onEnd: jest.fn() }) satisfies RecognizerEvents;
function load(Recognition: unknown) {
  (globalThis as { window?: unknown }).window = { isSecureContext: true, webkitSpeechRecognition: Recognition };
  let loaded!: typeof import("../recognizer");
  jest.isolateModules(() => { loaded = jest.requireActual(require.resolve("../recognizer").replace(/\.native\.ts$/, ".ts")); });
  return loaded;
}
beforeEach(() => {
  made.length = 0;
  jest.clearAllMocks();
});
afterAll(() => { delete (globalThis as { window?: unknown }).window; });

test("a browser that recognises on its maker's servers asks first, and a no opens nothing", async () => {
  const { recognizer } = load(FakeRecognition);
  const askConsent = jest.fn(async () => false);
  expect(await recognizer.start({ locale: "en-US", askConsent, signal: new AbortController().signal }, events())).toBeNull();
  expect(askConsent).toHaveBeenCalledTimes(1);
  expect(made).toHaveLength(0);
});

test("recognised on the device, nobody is asked and the browser is held to it", async () => {
  const { recognizer } = load(LocalRecognition);
  const askConsent = jest.fn(async () => true);
  const heard = events();
  await recognizer.start({ locale: "en-US", askConsent, signal: new AbortController().signal }, heard);
  expect(askConsent).not.toHaveBeenCalled();
  expect(made[0]).toMatchObject({ processLocally: true, lang: "en-US", continuous: true });
  const result = (transcript: string, isFinal: boolean) => ({ isFinal, 0: { transcript } });
  made[0]!.onresult!({ resultIndex: 1, results: [result("old", true), result("Buy milk", true), result(" and", false)] });
  expect(heard.onFinal.mock.calls).toEqual([["Buy milk"]]);
  expect(heard.onInterim.mock.calls).toEqual([[" and"]]);
  made[0]!.onerror!({ error: "no-speech" });
  made[0]!.onend!();
  expect(heard.onEnd).toHaveBeenCalledWith(undefined, { restart: true });
});

test("a language the browser can add is added, and if that fails it asks", async () => {
  LocalRecognition.available.mockResolvedValue("downloadable");
  const askConsent = jest.fn(async () => true);
  await load(LocalRecognition).recognizer.start({ locale: "de-DE", askConsent, signal: new AbortController().signal }, events());
  expect(LocalRecognition.install).toHaveBeenCalledWith({ langs: ["de-DE"], processLocally: true });
  expect(askConsent).not.toHaveBeenCalled();
  LocalRecognition.install.mockResolvedValue(false);
  await load(LocalRecognition).recognizer.start({ locale: "de-DE", askConsent, signal: new AbortController().signal }, events());
  expect(askConsent).toHaveBeenCalledTimes(1);
  expect((made[1] as { processLocally?: boolean }).processLocally).toBe(false);
});

test("names who hears: the browser's maker", () => {
  const { browserSpeechService } = load(FakeRecognition);
  expect(browserSpeechService("Mozilla/5.0 Chrome/140.0 Safari/537.36 Edg/140.0")).toBe("Microsoft");
  expect(browserSpeechService("Mozilla/5.0 Chrome/140.0 Safari/537.36")).toBe("Google");
  expect(browserSpeechService("Mozilla/5.0 Version/27.0 Safari/605.1")).toBe("Apple");
  expect(browserSpeechService("Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 CriOS/140.0 Mobile/15E148 Safari/604.1")).toBe("Apple");
  expect(browserSpeechService("Something else")).toBe("your browser's speech service");
});

test("a page whose server forbids the microphone has no recogniser to offer", () => {
  const { speechRecognitionClass } = jest.requireActual("../webSpeech");
  const allowsFeature = jest.fn(() => false);
  const page = { isSecureContext: true, webkitSpeechRecognition: FakeRecognition, document: { featurePolicy: { allowsFeature } } };
  (globalThis as { window?: unknown }).window = page;
  expect(speechRecognitionClass()).toBeNull();
  expect(allowsFeature).toHaveBeenCalledWith("microphone");
  allowsFeature.mockReturnValue(true);
  expect(speechRecognitionClass()).toBe(FakeRecognition);
  page.isSecureContext = false;
  expect(speechRecognitionClass()).toBeNull();
});

test("over before the browser said it started, it is aborted; over during the question, it never starts", async () => {
  const { recognizer } = load(LocalRecognition);
  const start = jest.spyOn(FakeRecognition.prototype, "start").mockImplementation(() => {});
  LocalRecognition.available.mockResolvedValue("available");
  const over = new AbortController();
  void recognizer.start({ locale: "en-US", askConsent: async () => true, signal: over.signal }, events());
  await new Promise((resolve) => setImmediate(resolve));
  expect(start).toHaveBeenCalledTimes(1);
  over.abort();
  expect(made[0]!.abort).toHaveBeenCalledTimes(1);
  start.mockRestore();

  made.length = 0;
  const asked = new AbortController();
  const askConsent = async () => { asked.abort(); return true; };
  expect(await load(FakeRecognition).recognizer.start({ locale: "en-US", askConsent, signal: asked.signal }, events())).toBeNull();
  expect(made).toHaveLength(0);
});

test("going on after a pause it does not look again or change route", async () => {
  LocalRecognition.available.mockClear();
  const { recognizer } = load(LocalRecognition);
  await recognizer.start({ locale: "en-US", askConsent: async () => true, signal: new AbortController().signal, route: "device" }, events());
  expect(LocalRecognition.available).not.toHaveBeenCalled();
  expect(made[0]).toMatchObject({ processLocally: true });
});

test("words the browser takes back are reported as gone", async () => {
  const heard = events();
  await load(LocalRecognition).recognizer.start({ locale: "en-US", askConsent: async () => true, signal: new AbortController().signal, route: "device" }, heard);
  made[0]!.onresult!({ resultIndex: 0, results: [{ isFinal: false, 0: { transcript: "noise" } }] });
  made[0]!.onresult!({ resultIndex: 0, results: [] });
  expect(heard.onInterim.mock.calls).toEqual([["noise"], [""]]);
});
