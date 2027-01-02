/**
 * The transcription service, behind one function so the vendor can change:
 * write another `Transcriber` and return it from `getTranscriber`.
 *
 * OpenAI's file transcription, as documented on 2027-01-01
 * (https://developers.openai.com/api/docs/guides/speech-to-text):
 * `POST /v1/audio/transcriptions`, model `gpt-transcribe`, which takes
 * `languages[]` (ISO 639-1) and not the older models' `language`. Those models
 * shut down on 2027-02-26. OpenAI lists the endpoint as not used for training
 * and not retained.
 */
export interface AudioTake {
  readonly bytes: Uint8Array<ArrayBuffer>;
  /** Bare, without parameters: `audio/webm`. */
  readonly mimeType: string;
  /** File extension the service knows the format by. */
  readonly extension: string;
  /** ISO 639-1, when the caller's language has such a code. */
  readonly language?: string;
}

export type Transcriber = (take: AudioTake) => Promise<string>;

/** The service answered with an error, or did not answer. Holds its status only, never what was said. */
export class TranscriptionError extends Error {
  constructor(readonly reason: "unsupported" | "failed", readonly status: number | null) {
    super(`transcription ${reason}${status === null ? "" : ` (HTTP ${status})`}`);
    this.name = "TranscriptionError";
  }
}

const OPENAI_URL = "https://api.openai.com/v1/audio/transcriptions";
export const OPENAI_MODEL = "gpt-transcribe";
const TIMEOUT_MS = 30_000;

/** What recorders produce, and the extension OpenAI reads the format from. */
const EXTENSIONS: Readonly<Record<string, string>> = {
  "audio/webm": "webm",
  "audio/ogg": "ogg",
  "audio/mp4": "m4a",
  "audio/m4a": "m4a",
  "audio/x-m4a": "m4a",
  "audio/mpeg": "mp3",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "audio/flac": "flac",
};

/** `audio/webm;codecs=opus` to its bare type and extension; null for a format the service does not take. */
export function audioFormat(mimeType: string): { mimeType: string; extension: string } | null {
  const bare = mimeType.split(";")[0]!.trim().toLowerCase();
  const extension = Object.hasOwn(EXTENSIONS, bare) ? EXTENSIONS[bare] : undefined;
  return extension ? { mimeType: bare, extension } : null;
}

/** `en-US` to `en`; undefined when the tag has no two-letter code. */
export function iso639(language: string | undefined): string | undefined {
  const code = language?.split(/[-_]/)[0]?.toLowerCase();
  return code && /^[a-z]{2}$/.test(code) ? code : undefined;
}

export function openAiTranscriber(apiKey: string, fetchImpl: typeof fetch = (url, init) => fetch(url, init)): Transcriber {
  return async ({ bytes, mimeType, extension, language }) => {
    const body = new FormData();
    body.append("model", OPENAI_MODEL);
    body.append("file", new Blob([bytes], { type: mimeType }), `dictation.${extension}`);
    if (language) body.append("languages[]", language);

    let response: Response;
    let answer: unknown;
    try {
      response = await fetchImpl(OPENAI_URL, {
        method: "POST",
        headers: { authorization: `Bearer ${apiKey}` },
        body,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      answer = response.ok ? await response.json() : null;
    } catch {
      throw new TranscriptionError("failed", null);
    }
    if (!response.ok) {
      throw new TranscriptionError(response.status === 400 || response.status === 415 ? "unsupported" : "failed", response.status);
    }
    const text = (answer as { text?: unknown } | null)?.text;
    if (typeof text !== "string") throw new TranscriptionError("failed", response.status);
    return text.trim();
  };
}

/** The configured service, or null: no key means no fallback. */
export function getTranscriber(env: Record<string, string | undefined> = process.env): Transcriber | null {
  const key = env.OPENAI_API_KEY?.trim();
  return key ? openAiTranscriber(key) : null;
}
