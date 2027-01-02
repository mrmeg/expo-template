/** @jest-environment node */
/** A take in the browser: whatever happens to the recorder, the microphone is let go. */
import type { DictationRecorder } from "../../../lib/dictation";

const recorder: DictationRecorder = jest.requireActual(require.resolve("../recorder").replace(/\.native\.ts$/, ".ts")).recorder;
const track = { stop: jest.fn() };
let media: FakeRecorder;
class FakeRecorder {
  static isTypeSupported = (type: string) => type === "audio/mp4";
  state = "inactive";
  mimeType = "audio/mp4";
  ondataavailable: ((event: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  constructor() { media = this; }
  start() { this.state = "recording"; }
  stop() {
    if (this.state === "inactive") throw new Error("InvalidStateError");
    this.state = "inactive";
    this.ondataavailable?.({ data: new Blob(["abc"]) });
    this.onstop?.();
  }
}
class FakeReader {
  result = "";
  onload: (() => void) | null = null;
  readAsDataURL(blob: Blob) { void blob.text().then((text) => { this.result = `data:;base64,${btoa(text)}`; this.onload?.(); }); }
}

beforeEach(() => {
  track.stop.mockClear();
  Object.assign(globalThis, { MediaRecorder: FakeRecorder, FileReader: FakeReader });
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: { mediaDevices: { getUserMedia: async () => ({ getTracks: () => [track] }) } } });
});
const start = async () => (await recorder.start(new AbortController().signal))!;

it("hands over the sound and lets the microphone go", async () => {
  expect(await (await start()).stop()).toEqual({ audio: btoa("abc"), mimeType: "audio/mp4" });
  expect(track.stop).toHaveBeenCalled();
});

it("lets it go when the recorder stopped by itself, and still hands over what there was", async () => {
  const take = await start();
  media.stop();
  expect(track.stop).toHaveBeenCalled();
  expect((await take.stop()).audio).toBe(btoa("abc"));
});

it("lets it go when dropped, and when it was over before the browser answered", async () => {
  (await start()).cancel();
  expect(track.stop).toHaveBeenCalled();
  track.stop.mockClear();
  const over = new AbortController();
  const opening = recorder.start(over.signal);
  over.abort();
  expect(await opening).toBeNull();
  expect(track.stop).toHaveBeenCalledTimes(1);
});
