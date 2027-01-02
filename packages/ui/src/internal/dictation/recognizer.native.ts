/**
 * Speech recognition on a phone, through `expo-speech-recognition`. On the
 * device whenever it can, and then only the microphone is asked for. Where the
 * system would send the sound away, the person is asked first: on iOS by Apple's
 * own question, which says so, and on Android by the consent sheet.
 */
import { Platform } from "react-native";
import { DictationError, type DictationErrorCode, type DictationRecognizer, type RecognizerContext, type RecognizerEvents, type RecognizerSession } from "../../lib/dictation";
import { inForeground } from "./inForeground";
import { nearestLocale } from "./nearestLocale";
import { speechModule, type SpeechModule } from "./speechModule";

const ERRORS: Readonly<Record<string, { code?: DictationErrorCode; restart?: boolean } | undefined>> = {
  // Ended by us, or by a phone call, Siri or an alarm: not an error to show.
  aborted: {},
  interrupted: {},
  "no-speech": { restart: true },
  "speech-timeout": { restart: true },
  "audio-capture": { code: "failed", restart: true },
  network: { code: "network", restart: true },
  "not-allowed": { code: "not_allowed" },
  "service-not-allowed": { code: "unavailable" },
  "language-not-supported": { code: "language_unsupported" },
};

/** Android recognises on the device, and without a pause between sentences, from 13 on. */
const isAndroid = Platform.OS === "android";
const androidOnDevice = isAndroid && Number(Platform.Version) >= 33;

/** The system has one recogniser, and its events do not say which session they are about. */
let ended: Promise<void> = Promise.resolve();

async function open(
  speech: SpeechModule, { signal }: RecognizerContext, locale: string, route: string, events: RecognizerEvents,
): Promise<RecognizerSession | null> {
  await ended;
  if (signal.aborted || !(await inForeground()) || signal.aborted) return null;
  let settle!: () => void;
  ended = new Promise((resolve) => { settle = resolve; });
  return new Promise<RecognizerSession>((resolve, reject) => {
    let started = false;
    let failure: { code?: DictationErrorCode; restart?: boolean } | undefined;
    let giveUp: ReturnType<typeof setTimeout> | undefined;
    let closed = false;
    const close = () => {
      if (closed) return;
      closed = true;
      clearTimeout(giveUp);
      for (const subscription of subscriptions) subscription.remove();
      settle();
      const error = failure?.code ? new DictationError(failure.code) : undefined;
      if (!started) reject(error ?? new DictationError("failed"));
      else events.onEnd(error, { restart: !failure || !!failure.restart });
    };
    const session: RecognizerSession = {
      route,
      stop: () => {
        if (!closed) speech.stop();
      },
      abort: () => {
        if (closed) return;
        speech.abort();
        // The next session waits for this one's `end`, but not for ever.
        giveUp ??= setTimeout(close, 1_000);
      },
    };
    const subscriptions = [
      speech.addListener("start", () => {
        started = true;
        resolve(session);
      }),
      speech.addListener("result", ({ isFinal, results }) => {
        const text = results[0]?.transcript ?? "";
        // Empty too: the phone can take back what it thought it heard.
        if (isFinal) events.onFinal(text);
        else events.onInterim(text);
      }),
      speech.addListener("nomatch", () => events.onInterim("")),
      speech.addListener("error", ({ error }) => {
        failure = ERRORS[error] ?? { code: "failed" };
        // A session that never started may send no `end`.
        if (!started) giveUp ??= setTimeout(close, 300);
      }),
      speech.addListener("end", close),
    ];
    // Also before the system says it has started, when nobody has `session` yet.
    signal.addEventListener("abort", session.abort);
    try {
      speech.start({
        lang: locale,
        interimResults: true,
        continuous: !isAndroid || androidOnDevice,
        requiresOnDeviceRecognition: route === "device",
        addsPunctuation: true,
      });
    } catch {
      failure = { code: "failed" };
      close();
    }
  });
}

/** Languages whose download was offered since the app started. */
const offered = new Set<string>();

/** The system's tag for each language dictated so far, so that going on after a pause keeps it. */
const spoken = new Map<string, string>();

/** "device", or the service that would get the sound. */
async function androidRoute(speech: SpeechModule, locale: string): Promise<string> {
  if (androidOnDevice && speech.supportsOnDeviceRecognition()) {
    const { locales, installedLocales } = await speech.getSupportedLocales({}).catch(() => ({ locales: [], installedLocales: [] }));
    const installed = nearestLocale(locale, installedLocales);
    if (installed) {
      spoken.set(locale, installed);
      return "device";
    }
    const supported = nearestLocale(locale, locales);
    if (supported && !offered.has(locale)) {
      offered.add(locale);
      spoken.set(locale, supported);
      const { status } = await speech.androidTriggerOfflineModelDownload({ locale: supported }).catch(() => ({ status: "failed" }));
      if (status === "download_success") return "device";
      if (status !== "failed") throw new DictationError("model_downloading");
    }
  }
  const service = speech.getDefaultRecognitionService().packageName;
  return service.startsWith("com.google.") ? "Google" : "your phone's speech service";
}

/** iOS answers "on the device" for the phone's own language only, so another one is found out by trying. */
const notOnThisPhone = new Set<string>();

export const recognizer: DictationRecognizer = {
  async start(context, events) {
    const { locale, askConsent, signal, route } = context;
    const speech = speechModule();
    if (!speech) throw new DictationError("unavailable");
    if (!isAndroid) {
      if (!(await speech.requestMicrophonePermissionsAsync()).granted) throw new DictationError("not_allowed");
      if (!spoken.has(locale)) {
        const { locales } = await speech.getSupportedLocales({}).catch(() => ({ locales: [] }));
        spoken.set(locale, nearestLocale(locale, locales) ?? locale);
      }
      const tag = spoken.get(locale)!;
      if (speech.supportsOnDeviceRecognition() && !notOnThisPhone.has(locale) && (!route || route === "device")) {
        try {
          return await open(speech, context, tag, "device", events);
        } catch (error) {
          // iOS says "not allowed" for a language it cannot recognise on the
          // device. The microphone was allowed a moment ago, so it is that.
          if (route || signal.aborted) throw error;
          const code = error instanceof DictationError ? error.code : undefined;
          if (code !== "not_allowed" && code !== "language_unsupported") throw error;
          if (!(await speech.getMicrophonePermissionsAsync()).granted) throw error;
          notOnThisPhone.add(locale);
        }
      }
      if (!(await speech.requestSpeechRecognizerPermissionsAsync()).granted) throw new DictationError("not_allowed");
      return open(speech, context, tag, "Apple", events);
    }
    const to = route ?? await androidRoute(speech, locale);
    if (signal.aborted || (to !== "device" && !(await askConsent(to)))) return null;
    if (!(await speech.requestMicrophonePermissionsAsync()).granted) throw new DictationError("not_allowed");
    return open(speech, context, spoken.get(locale) ?? locale, to, events);
  },
};
