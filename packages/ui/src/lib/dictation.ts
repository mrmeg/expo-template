/**
 * Dictation without React: one listening session over a recogniser (speech to
 * text as it is spoken) or, where there is none, a recorded take sent to the
 * app's `transcribe`. `TextInput`'s `dictation` is built on it.
 *
 * Two rules hold here. Nothing falls back from a recogniser to a recording: an
 * upload happens only where no recogniser exists, never because one failed. And
 * the microphone has one owner: starting a dictation finishes any other.
 */
export type DictationState = "idle" | "starting" | "listening" | "transcribing" | "error";

export type DictationErrorCode =
  /** The microphone, or speech recognition, is not allowed for this app. */
  | "not_allowed"
  | "language_unsupported"
  /** Android is fetching the language for use on the device. Try again soon. */
  | "model_downloading"
  | "network"
  | "transcription_failed"
  | "unavailable"
  | "failed";

export class DictationError extends Error {
  readonly code: DictationErrorCode;
  constructor(code: DictationErrorCode, options?: { cause?: unknown }) {
    super(`Dictation: ${code}`, options);
    this.name = "DictationError";
    this.code = code;
  }
}

/** A recording for `transcribe`: a minute of speech at most, mono. */
export interface DictationTake {
  /** Base64, without a `data:` prefix. */
  audio: string;
  /** As the recorder reports it, such as `audio/mp4` or `audio/webm;codecs=opus`. */
  mimeType: string;
  /** What the person is probably speaking, a BCP 47 tag. */
  language: string;
}

/** Turns a take into text where the device has no recogniser of its own. */
export interface DictationTranscriber {
  /** Who receives the recording, as the consent sheet names them: "OpenAI". */
  service: string;
  /**
   * How many days your server keeps the text, which the consent sheet then
   * says. Leave it out when the text is not kept.
   */
  textKeptDays?: number;
  transcribe(take: DictationTake): Promise<string>;
}

export interface RecognizerEvents {
  /** What is heard so far of the sentence being spoken; replaces the last one. */
  onInterim(text: string): void;
  onFinal(text: string): void;
  /** The session is over. No error: it ended by itself, or was stopped. */
  onEnd(error?: DictationError, options?: { restart: boolean }): void;
}

export interface RecognizerSession {
  /** Where the sound goes: "device", or the service that gets it. */
  route: string;
  /** Finish what was heard, then end. */
  stop(): void;
  /** End now and drop what is pending. */
  abort(): void;
}

export interface DictationContext {
  locale: string;
  /** Resolves true once the person has agreed that `service` gets their voice. */
  askConsent(service: string): Promise<boolean>;
}

export interface RecognizerContext extends DictationContext {
  /**
   * Aborted when the dictation is over. It can come while the microphone is
   * opening, before there is a session to abort: open nothing after it, and
   * close what is opening.
   */
  signal: AbortSignal;
  /** Set when a dictation goes on after a pause: the same route again, or an error. Never another. */
  route?: string;
}

export interface DictationRecognizer {
  /** Resolves once the microphone is open, or null when consent was declined. */
  start(context: RecognizerContext, events: RecognizerEvents): Promise<RecognizerSession | null>;
}

export interface DictationRecorder {
  /** Resolves once the microphone is open, or null when `signal` was aborted before. */
  start(signal: AbortSignal): Promise<{
    stop(): Promise<Omit<DictationTake, "language">>;
    cancel(): void;
  } | null>;
}

export interface DictationSnapshot {
  state: DictationState;
  interim: string;
  error: DictationError | null;
}

export interface DictationOptions {
  locale: string;
  /** As in `DictationContext`. When `signal` is aborted the dictation is over: take the question away. */
  askConsent(service: string, signal: AbortSignal): Promise<boolean>;
  recognizer: DictationRecognizer | null;
  /** Used only when `recognizer` is null and `transcribe` is given. */
  recorder?: DictationRecorder | null;
  transcribe?: DictationTranscriber;
  onFinal(text: string): void;
  onChange(snapshot: DictationSnapshot): void;
}

export interface Dictation {
  /** Starts; while starting, calls it off; while listening, stops and keeps what was heard. */
  toggle(): void;
  /** Ends at once and keeps what was heard. An unsent recording is dropped. */
  finish(): void;
  /** Ends at once and drops what is pending. */
  cancel(): void;
}

/** Sessions in a row that may end without hearing anything before dictation stops. */
const MAX_RESTARTS = 3;
const MAX_TAKE_MS = 60_000;
/** How long a stopped session may take to hand over its last words. */
const STOP_GRACE_MS = 2_000;

let owner: Dictation | null = null;

const asDictationError = (error: unknown, code: DictationErrorCode) =>
  error instanceof DictationError ? error : new DictationError(code, { cause: error });

export function createDictation(options: DictationOptions): Dictation {
  let state: DictationState = "idle";
  let interim = "";
  /** Raised by every start and end, so that late answers of an earlier run are ignored. */
  let run = 0;
  /** Opening the microphone: a permission or consent question may be on screen. */
  let starting = false;
  let stopping = false;
  let restarts = 0;
  let session: RecognizerSession | null = null;
  let take: Awaited<ReturnType<DictationRecorder["start"]>> | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let opening = new AbortController();

  const report = (next: DictationState, error: DictationError | null = null) => {
    state = next;
    options.onChange({ state, interim, error });
  };
  const commit = (text: string) => {
    interim = "";
    const spoken = text.trim();
    if (spoken) options.onFinal(spoken);
  };
  const end = (error: DictationError | null = null) => {
    run += 1;
    opening.abort();
    clearTimeout(timer);
    starting = stopping = false;
    session = null;
    take = null;
    interim = "";
    if (owner === self) owner = null;
    report(error ? "error" : "idle", error);
  };

  async function listen(recognizer: DictationRecognizer, current: number, route?: string): Promise<void> {
    let over = false;
    let used = route;
    const live = () => !over && current === run;
    const { signal } = opening;
    const events: RecognizerEvents = {
      onInterim: (text) => {
        if (!live()) return;
        if (text) restarts = 0;
        interim = text;
        report("listening");
      },
      onFinal: (text) => {
        if (!live()) return;
        restarts = 0;
        commit(text);
        report("listening");
      },
      onEnd: (error, { restart } = { restart: !error }) => {
        if (!live()) return;
        over = true;
        session = null;
        // A session that ends mid-sentence has no final for it.
        commit(interim);
        if (stopping) end();
        else if (!restart) end(error);
        else if (restarts < MAX_RESTARTS) {
          restarts += 1;
          void listen(recognizer, current, used);
        } else end(error);
      },
    };
    try {
      const opened = await recognizer.start(
        { locale: options.locale, askConsent: (service) => options.askConsent(service, signal), signal, route },
        events,
      );
      used = opened?.route;
      if (!live()) {
        // Ended while the microphone was opening. `over` is a session that came and went.
        if (!over) opened?.abort();
        return;
      }
      if (!opened) return end();
      starting = false;
      session = opened;
      report("listening");
    } catch (error) {
      if (current === run) end(asDictationError(error, "failed"));
    }
  }

  async function record(recorder: DictationRecorder, transcriber: DictationTranscriber, current: number): Promise<void> {
    try {
      if (!(await options.askConsent(transcriber.service, opening.signal))) {
        if (current === run) end();
        return;
      }
      if (current !== run) return;
      const opened = await recorder.start(opening.signal);
      if (current !== run) return opened?.cancel();
      if (!opened) return end();
      starting = false;
      take = opened;
      timer = setTimeout(() => void send(current), MAX_TAKE_MS);
      report("listening");
    } catch (error) {
      if (current === run) end(asDictationError(error, "failed"));
    }
  }

  async function send(current: number): Promise<void> {
    const recorded = take;
    const transcriber = options.transcribe;
    if (!recorded || !transcriber) return;
    take = null;
    clearTimeout(timer);
    // The microphone is free: a dictation elsewhere does not cost these words.
    if (owner === self) owner = null;
    report("transcribing");
    try {
      const audio = await recorded.stop();
      if (current !== run) return;
      const text = await transcriber.transcribe({ ...audio, language: options.locale });
      if (current !== run) return;
      commit(text);
      end();
    } catch (error) {
      if (current === run) end(asDictationError(error, "transcription_failed"));
    }
  }

  function start() {
    owner?.finish();
    owner = self;
    run += 1;
    opening = new AbortController();
    starting = true;
    restarts = 0;
    report("starting");
    // Called off by whoever was told.
    if (!starting) return;
    const { recognizer, recorder, transcribe } = options;
    if (recognizer) void listen(recognizer, run);
    else if (recorder && transcribe) void record(recorder, transcribe, run);
    else end(new DictationError("unavailable"));
  }

  function leave() {
    const [open, recorded] = [session, take];
    end();
    open?.abort();
    recorded?.cancel();
  }

  const self: Dictation = {
    toggle() {
      if (starting) leave();
      else if (take) void send(run);
      else if (state === "listening" && !stopping) {
        // Between two sessions there is nothing more to hear.
        if (!session) return self.finish();
        stopping = true;
        session.stop();
        timer = setTimeout(() => self.finish(), STOP_GRACE_MS);
      } else if (state === "idle" || state === "error") start();
    },
    finish() {
      if (!starting && state !== "listening" && state !== "transcribing") return;
      commit(interim);
      leave();
    },
    cancel() {
      if (starting || state === "listening" || state === "transcribing") leave();
    },
  };
  return self;
}

export interface TextSelection {
  start: number;
  end: number;
}

/** Within the text, and never between the two halves of an emoji. */
function wholeCharacter(text: string, offset: number): number {
  const at = Math.min(Math.max(0, offset), text.length);
  return /^[\uDC00-\uDFFF]/.test(text.slice(at)) && /[\uD800-\uDBFF]$/.test(text.slice(0, at)) ? at + 1 : at;
}

/** Written without spaces between words. */
const UNSPACED = new Set(["ja", "zh", "th", "lo", "km", "my", "yue"]);

/**
 * Puts spoken words into a field's text in place of the selection, with the
 * spaces a person would type around them. Returns the text and where the caret
 * goes: after the words. What does not fit `maxLength` is left out.
 */
export function insertSpokenText(
  text: string,
  selection: TextSelection,
  spoken: string,
  { maxLength, multiline = false, locale = "" }: { maxLength?: number; multiline?: boolean; locale?: string } = {},
): { text: string; caret: number } {
  const from = wholeCharacter(text, Math.min(selection.start, selection.end));
  const to = wholeCharacter(text, Math.max(selection.start, selection.end));
  const before = text.slice(0, from);
  const after = text.slice(to);
  let words = (multiline ? spoken : spoken.replace(/\s+/g, " ")).trim();
  if (!UNSPACED.has(locale.split(/[-_]/)[0]!.toLowerCase())) {
    if (words && before && !/[\s([{"“‘¿¡/-]$/u.test(before) && !/^[.,!?;:)\]}%]/u.test(words)) words = ` ${words}`;
    if (words && after && !/^[\s.,!?;:)\]}"”’%]/u.test(after)) words += " ";
  }
  if (maxLength !== undefined) {
    words = words.slice(0, Math.max(0, maxLength - before.length - after.length));
    // Not half of an emoji.
    if (/[\uD800-\uDBFF]$/.test(words)) words = words.slice(0, -1);
  }
  return { text: before + words + after, caret: before.length + words.length };
}
