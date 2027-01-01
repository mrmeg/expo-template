/** The speech domain's implementations, for `server/ops/registry.ts`. */
import { MAX_AUDIO_BYTES, speechStatus, transcribeSpeech } from "@/core/speech/operations";
import { implement } from "@/server/ops/ops";
import { JOURNAL_DAYS } from "@/server/ops/retention";

import { audioFormat, getTranscriber, iso639, TranscriptionError } from "./transcriber";

export const speechStatusHandler = implement(speechStatus, async () => ({ serverFallback: getTranscriber() !== null, textKeptDays: JOURNAL_DAYS }));

export const transcribeSpeechHandler = implement(transcribeSpeech, async (input, ctx) => {
  const transcribe = getTranscriber();
  if (!transcribe) throw ctx.refuse("not_configured");
  const format = audioFormat(input.mimeType);
  if (!format) throw ctx.refuse("audio_unsupported");
  const bytes = new Uint8Array(Buffer.from(input.audio, "base64"));
  if (bytes.byteLength > MAX_AUDIO_BYTES) throw ctx.refuse("audio_too_long");

  try {
    return { text: await transcribe({ bytes, ...format, language: iso639(input.language) }) };
  } catch (error) {
    if (!(error instanceof TranscriptionError)) throw error;
    // The status alone: neither the recording nor the service's answer belongs in a log.
    ctx.log.warn("transcription failed", { reason: error.reason, status: error.status });
    throw ctx.refuse(error.reason === "unsupported" ? "audio_unsupported" : "transcription_failed");
  }
});

export const speechOperations = [speechStatusHandler, transcribeSpeechHandler];
