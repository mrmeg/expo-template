/** @jest-environment node */
import {
  createDictation, DictationError, insertSpokenText,
  type DictationOptions, type DictationRecognizer, type DictationRecorder, type DictationSnapshot, type RecognizerContext, type RecognizerEvents, type RecognizerSession,
} from "../dictation";

const settle = () => new Promise((resolve) => setImmediate(resolve));

function fakeRecognizer() {
  const sessions: { events: RecognizerEvents; stop: jest.Mock; abort: jest.Mock }[] = [];
  const recognizer: DictationRecognizer = {
    start: jest.fn(async (_context, events) => {
      const session = { route: "device", events, stop: jest.fn(), abort: jest.fn() };
      sessions.push(session);
      return session;
    }),
  };
  return { recognizer, sessions };
}

function setup(options: Partial<DictationOptions>) {
  const heard: string[] = [];
  const seen: DictationSnapshot[] = [];
  const dictation = createDictation({
    recognizer: null, locale: "en-US", askConsent: async () => true,
    onFinal: (text) => heard.push(text), onChange: (snapshot) => seen.push(snapshot), ...options,
  });
  return { dictation, heard, now: () => seen.at(-1)!, seen };
}

function fakeRecorder() {
  const stop = jest.fn(async () => ({ audio: "AAAA", mimeType: "audio/mp4" }));
  const cancel = jest.fn();
  const recorder: DictationRecorder = { start: jest.fn(async () => ({ stop, cancel })) };
  return { recorder, stop, cancel };
}

describe("with a recogniser", () => {
  test("interim words are reported, final ones handed over, and a stop waits for the last of them", async () => {
    const { recognizer, sessions } = fakeRecognizer();
    const { dictation, heard, now } = setup({ recognizer });
    dictation.toggle();
    await settle();
    expect(now()).toMatchObject({ state: "listening", interim: "" });
    sessions[0]!.events.onInterim("water the");
    expect(now().interim).toBe("water the");
    expect(heard).toEqual([]);
    dictation.toggle();
    expect(sessions[0]!.stop).toHaveBeenCalledTimes(1);
    sessions[0]!.events.onFinal("Water the plants.");
    sessions[0]!.events.onEnd();
    expect(heard).toEqual(["Water the plants."]);
    expect(now()).toEqual({ state: "idle", interim: "", error: null });
  });

  test("a session that ends mid-sentence keeps the words and is opened again; three silent ones in a row end it", async () => {
    const { recognizer, sessions } = fakeRecognizer();
    const { dictation, heard, now } = setup({ recognizer });
    dictation.toggle();
    await settle();
    sessions[0]!.events.onInterim("one minute of");
    sessions[0]!.events.onEnd();
    expect(heard).toEqual(["one minute of"]);
    await settle();
    sessions[1]!.events.onFinal("speech");
    for (let n = 1; n <= 4; n += 1) {
      expect(now().state).toBe("listening");
      sessions[n]!.events.onEnd();
      await settle();
    }
    expect(sessions).toHaveLength(5);
    expect(now()).toMatchObject({ state: "idle", error: null });
  });

  test("an error that cannot pass ends it at once; one that can is shown only after the retries", async () => {
    const { recognizer, sessions } = fakeRecognizer();
    const { dictation, now } = setup({ recognizer });
    dictation.toggle();
    await settle();
    sessions[0]!.events.onEnd(new DictationError("not_allowed"), { restart: false });
    expect(now()).toMatchObject({ state: "error", error: { code: "not_allowed" } });
    dictation.toggle();
    for (let n = 1; n <= 4; n += 1) {
      await settle();
      sessions[n]!.events.onEnd(new DictationError("network"), { restart: true });
    }
    expect(now()).toMatchObject({ state: "error", error: { code: "network" } });
  });

  test("a recogniser that fails never becomes a recording", async () => {
    const { recorder } = fakeRecorder();
    const transcribe = { service: "Example", transcribe: jest.fn() };
    const askConsent = jest.fn(async () => true);
    const { dictation, now } = setup({
      recognizer: { start: async () => { throw new DictationError("unavailable"); } }, recorder, transcribe, askConsent,
    });
    dictation.toggle();
    await settle();
    expect(now()).toMatchObject({ state: "error", error: { code: "unavailable" } });
    expect(recorder.start).not.toHaveBeenCalled();
    expect(askConsent).not.toHaveBeenCalled();
  });

  test("one at a time: another start finishes the first and keeps its words; late events are ignored", async () => {
    const a = fakeRecognizer();
    const b = fakeRecognizer();
    const first = setup({ recognizer: a.recognizer });
    const second = setup({ recognizer: b.recognizer });
    first.dictation.toggle();
    await settle();
    a.sessions[0]!.events.onInterim("half a thought");
    second.dictation.toggle();
    await settle();
    expect(a.sessions[0]!.abort).toHaveBeenCalled();
    expect(first.heard).toEqual(["half a thought"]);
    expect(first.now().state).toBe("idle");
    a.sessions[0]!.events.onFinal("half a thought, late");
    expect(first.heard).toHaveLength(1);
    expect(second.now().state).toBe("listening");
    second.dictation.cancel();
  });

  test("cancelled while the microphone opens, it is closed again and nothing is reported as heard", async () => {
    let open!: (session: RecognizerSession) => void;
    const abort = jest.fn();
    const { dictation, now, heard } = setup({ recognizer: { start: () => new Promise((resolve) => { open = resolve; }) } });
    dictation.toggle();
    dictation.toggle();
    expect(now().state).toBe("idle");
    open({ route: "device", stop: () => {}, abort });
    await settle();
    expect(abort).toHaveBeenCalledTimes(1);
    expect(heard).toEqual([]);
  });

  test("a stop the system never answers ends after two seconds", async () => {
    const { recognizer, sessions } = fakeRecognizer();
    const { dictation, heard, now } = setup({ recognizer });
    dictation.toggle();
    await settle();
    sessions[0]!.events.onInterim("last words");
    jest.useFakeTimers();
    dictation.toggle();
    jest.advanceTimersByTime(2_000);
    jest.useRealTimers();
    expect(heard).toEqual(["last words"]);
    expect(now().state).toBe("idle");
  });
});

describe("what a recogniser is told", () => {
  test("a restart keeps the route of the dictation; the next dictation chooses again", async () => {
    const { recognizer, sessions } = fakeRecognizer();
    const { dictation } = setup({ recognizer });
    const routes = () => (recognizer.start as jest.Mock).mock.calls.map(([context]) => (context as RecognizerContext).route);
    dictation.toggle();
    await settle();
    sessions[0]!.events.onEnd();
    await settle();
    sessions[1]!.events.onEnd();
    await settle();
    dictation.cancel();
    dictation.toggle();
    await settle();
    expect(routes()).toEqual([undefined, "device", "device", undefined]);
    dictation.cancel();
  });

  test.each(["toggle", "finish", "cancel"] as const)("%s while the microphone opens aborts it, without waiting for it to open", async (how) => {
    let signal!: AbortSignal;
    const { dictation } = setup({ recognizer: { start: (context) => { signal = context.signal; return new Promise(() => {}); } } });
    dictation.toggle();
    expect(signal.aborted).toBe(false);
    dictation[how]();
    expect(signal.aborted).toBe(true);
  });

  test("a stop between two sessions ends at once and aborts the one that is opening", async () => {
    const { recognizer, sessions } = fakeRecognizer();
    const { dictation, now } = setup({ recognizer });
    dictation.toggle();
    await settle();
    let signal!: AbortSignal;
    (recognizer.start as jest.Mock).mockImplementationOnce((context: RecognizerContext) => { signal = context.signal; return new Promise(() => {}); });
    sessions[0]!.events.onEnd();
    dictation.toggle();
    expect(now().state).toBe("idle");
    expect(signal.aborted).toBe(true);
  });

  test("words it takes back are not kept", async () => {
    const { recognizer, sessions } = fakeRecognizer();
    const { dictation, heard } = setup({ recognizer });
    dictation.toggle();
    await settle();
    sessions[0]!.events.onInterim("noise");
    sessions[0]!.events.onInterim("");
    dictation.toggle();
    sessions[0]!.events.onEnd();
    expect(heard).toEqual([]);
  });
});

describe("without one", () => {
  const transcribe = () => ({ service: "Example", transcribe: jest.fn(async () => " Buy milk. ") });

  test("asks before the microphone opens, and a no records and sends nothing", async () => {
    const { recorder } = fakeRecorder();
    const service = transcribe();
    const askConsent = jest.fn(async () => false);
    const { dictation, now } = setup({ recorder, transcribe: service, askConsent });
    dictation.toggle();
    await settle();
    expect(askConsent).toHaveBeenCalledWith("Example", expect.any(AbortSignal));
    expect(recorder.start).not.toHaveBeenCalled();
    expect(service.transcribe).not.toHaveBeenCalled();
    expect(now().state).toBe("idle");
  });

  test("records a take, sends it with the language, and hands over the text", async () => {
    const { recorder } = fakeRecorder();
    const service = transcribe();
    const { dictation, heard, seen } = setup({ recorder, transcribe: service });
    dictation.toggle();
    await settle();
    dictation.toggle();
    await settle();
    expect(service.transcribe).toHaveBeenCalledWith({ audio: "AAAA", mimeType: "audio/mp4", language: "en-US" });
    expect(heard).toEqual(["Buy milk."]);
    expect(seen.map(({ state }) => state)).toEqual(["starting", "listening", "transcribing", "idle"]);
  });

  test("a dictation elsewhere does not cost the words of a take that is already sent", async () => {
    const { recorder } = fakeRecorder();
    let answer!: (text: string) => void;
    const first = setup({ recorder, transcribe: { service: "Example", transcribe: () => new Promise((resolve) => { answer = resolve; }) } });
    first.dictation.toggle();
    await settle();
    first.dictation.toggle();
    await settle();
    const second = setup({ recognizer: fakeRecognizer().recognizer });
    second.dictation.toggle();
    await settle();
    answer("Buy milk.");
    await settle();
    expect(first.heard).toEqual(["Buy milk."]);
    expect(second.now().state).toBe("listening");
    second.dictation.cancel();
  });

  test("a take ends by itself after a minute", async () => {
    const { recorder, stop } = fakeRecorder();
    const { dictation } = setup({ recorder, transcribe: transcribe() });
    jest.useFakeTimers({ doNotFake: ["setImmediate"] });
    dictation.toggle();
    await settle();
    jest.advanceTimersByTime(59_999);
    expect(stop).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(stop).toHaveBeenCalledTimes(1);
    jest.useRealTimers();
    await settle();
  });

  test("left while recording, the take is dropped; left while sending, its answer is", async () => {
    const { recorder, cancel } = fakeRecorder();
    const service = transcribe();
    const { dictation, heard } = setup({ recorder, transcribe: service });
    dictation.toggle();
    await settle();
    dictation.finish();
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(service.transcribe).not.toHaveBeenCalled();
    dictation.toggle();
    await settle();
    dictation.toggle();
    dictation.cancel();
    await settle();
    expect(heard).toEqual([]);
  });

  test("a failed transcription is an error with its code", async () => {
    const { recorder } = fakeRecorder();
    const { dictation, now } = setup({ recorder, transcribe: { service: "Example", transcribe: async () => { throw new Error("500"); } } });
    dictation.toggle();
    await settle();
    dictation.toggle();
    await settle();
    expect(now()).toMatchObject({ state: "error", error: { code: "transcription_failed" } });
  });

  test("with neither there is nothing to start", () => {
    const { dictation, now } = setup({});
    dictation.toggle();
    expect(now()).toMatchObject({ state: "error", error: { code: "unavailable" } });
  });
});

describe("insertSpokenText", () => {
  const at = (n: number, end = n) => ({ start: n, end });
  test.each([
    ["", at(0), "Buy milk", {}, "Buy milk", 8],
    ["Buy", at(3), "milk", {}, "Buy milk", 8],
    ["Buy ", at(4), "milk", {}, "Buy milk", 8],
    ["Buy milk", at(3), "oat", {}, "Buy oat milk", 7],
    ["Buy old milk", at(4, 7), "oat", {}, "Buy oat milk", 7],
    ["Buy milk", at(8), ", please", {}, "Buy milk, please", 16],
    ["(", at(1), "milk", {}, "(milk", 5],
    ["Buy", at(99), "milk", {}, "Buy milk", 8],
    ["買う", at(2), "牛乳", { locale: "ja-JP" }, "買う牛乳", 4],
    ["Buy", at(3), "milk and eggs", { maxLength: 8 }, "Buy milk", 8],
    ["abc", at(3), "milk", { maxLength: 3 }, "abc", 3],
    ["", at(0), "one\ntwo", {}, "one two", 7],
    ["", at(0), "one\ntwo", { multiline: true }, "one\ntwo", 7],
    ["", at(0), "a😀", { maxLength: 2 }, "a", 1],
    ["😀 milk", at(1), "oat", {}, "😀 oat milk", 6],
  ])("%j at %j + %j %j", (text, selection, spoken, options, expected, caret) => {
    expect(insertSpokenText(text, selection, spoken, options)).toEqual({ text: expected, caret });
  });
});
