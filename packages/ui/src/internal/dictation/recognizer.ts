/**
 * Speech recognition in the browser. On the device where the browser can;
 * otherwise the browser sends the sound to its maker, so the person is asked
 * first. It never changes from one to the other during a dictation.
 */
import { DictationError, type DictationErrorCode, type DictationRecognizer, type RecognizerEvents } from "../../lib/dictation";
import { speechRecognitionClass, type WebRecognition, type WebRecognitionClass } from "./webSpeech";

const ERRORS: Readonly<Record<string, { code: DictationErrorCode; restart?: boolean } | undefined>> = {
  "not-allowed": { code: "not_allowed" },
  "service-not-allowed": { code: "unavailable" },
  "language-not-supported": { code: "language_unsupported" },
  "audio-capture": { code: "failed", restart: true },
  network: { code: "network", restart: true },
};

const within = <T>(work: Promise<T>, ms: number, otherwise: T): Promise<T> => {
  let timer: ReturnType<typeof setTimeout>;
  return Promise.race([
    work.catch(() => otherwise),
    new Promise<T>((resolve) => { timer = setTimeout(() => resolve(otherwise), ms); }),
  ]).finally(() => clearTimeout(timer));
};

/** Who a browser sends speech to. */
export function browserSpeechService(userAgent: string): string {
  if (/Edg\//.test(userAgent)) return "Microsoft";
  if (/Chrome\/|CriOS\//.test(userAgent)) return "Google";
  if (/Safari\//.test(userAgent)) return "Apple";
  return "your browser's speech service";
}

async function runsOnDevice(Recognition: WebRecognitionClass, locale: string): Promise<boolean> {
  if (!Recognition.available || !("processLocally" in Recognition.prototype)) return false;
  const options = { langs: [locale], processLocally: true as const };
  const status = await within(Recognition.available(options), 1_500, "unavailable");
  if (status === "available") return true;
  // A browser does not say that a language is already there until it is asked
  // to install it, so this is quick when it is. A longer download goes on by
  // itself and serves the next time.
  if (status !== "downloadable" || !Recognition.install) return false;
  return within(Recognition.install(options), 3_000, false);
}

/** What the last dictation found, so a restart neither asks nor looks again. */
let chosen: { locale: string; onDevice: boolean } | null = null;

function open(Recognition: WebRecognitionClass, locale: string, onDevice: boolean, events: RecognizerEvents) {
  return new Promise<WebRecognition>((resolve, reject) => {
    const recognition = new Recognition();
    recognition.lang = locale;
    recognition.continuous = true;
    recognition.interimResults = true;
    if (onDevice) recognition.processLocally = true;
    let started = false;
    let failure: { code: DictationErrorCode; restart?: boolean } | undefined;
    recognition.onstart = () => {
      started = true;
      resolve(recognition);
    };
    recognition.onresult = ({ resultIndex, results }) => {
      let interim = "";
      for (let i = resultIndex; i < results.length; i += 1) {
        const result = results[i]!;
        if (result.isFinal) events.onFinal(result[0].transcript);
        else interim += result[0].transcript;
      }
      if (interim) events.onInterim(interim);
    };
    recognition.onerror = ({ error }) => {
      if (error !== "no-speech" && error !== "aborted") failure = ERRORS[error] ?? { code: "failed" };
    };
    recognition.onend = () => {
      const error = failure && new DictationError(failure.code);
      if (!started) reject(error ?? new DictationError("unavailable"));
      else events.onEnd(error, { restart: !failure || !!failure.restart });
    };
    recognition.start();
  });
}

export const recognizer: DictationRecognizer = {
  async start({ locale, askConsent }, events) {
    const Recognition = speechRecognitionClass();
    if (!Recognition) throw new DictationError("unavailable");
    if (chosen?.locale !== locale || !chosen.onDevice) {
      chosen = { locale, onDevice: await runsOnDevice(Recognition, locale) };
    }
    if (!chosen.onDevice && !(await askConsent(browserSpeechService(navigator.userAgent)))) return null;
    const recognition = await open(Recognition, locale, chosen.onDevice, events);
    return { stop: () => recognition.stop(), abort: () => recognition.abort() };
  },
};
