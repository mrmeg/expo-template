/**
 * Speech to text on this app's server: the fallback for a device or browser
 * with no speech recogniser. Recognition otherwise stays with the device
 * (`TextInput`'s `dictation`), and nothing here is called.
 */
import * as z from "zod";

import { defineOperation } from "@mrmeg/ops";

/** Largest recording `speech.transcribe` takes, decoded. A minute of speech is well under it. */
export const MAX_AUDIO_BYTES = 2 * 1024 * 1024;

/** Whether this server can transcribe a recording. False without a key, and then no app shows the fallback. */
export const speechStatus = defineOperation({
  name: "speech.status",
  title: "Whether the server can transcribe speech",
  kind: "read",
  openWorld: false,
  access: "public",
  input: z.object({}),
  output: z.object({
    serverFallback: z.boolean(),
    /** How long the journal keeps what `speech.transcribe` returned: people are told before they agree. Left out when it keeps nothing. */
    textKeptDays: z.number().int().positive().optional(),
  }),
});

/**
 * An action: it calls the transcription service with no transaction open.
 *
 * `sensitiveInput`: the input is a recording of someone's voice, so the journal
 * keeps its digest, never the audio. The transcript is the result, which the
 * journal does keep (30 days by default) so that a retry is not charged twice.
 */
export const transcribeSpeech = defineOperation({
  name: "speech.transcribe",
  title: "Turn a recording into text",
  kind: "create",
  action: true,
  openWorld: true,
  access: "user",
  sensitiveInput: true,
  rateLimit: { per: "user", limit: 60, windowSeconds: 86_400 },
  input: z.object({
    /**
     * The recording, base64. The handler refuses more than `MAX_AUDIO_BYTES`
     * with `audio_too_long`; this higher bound only stops absurd bodies.
     */
    audio: z.base64().min(1).max(6_000_000),
    /** As the recorder reports it, codecs included: `audio/webm;codecs=opus`. */
    mimeType: z.string().min(1).max(100),
    /** A BCP 47 tag, such as `en-US`: what the person is probably speaking. */
    language: z.string().max(35).optional(),
  }),
  output: z.object({ text: z.string() }),
  errors: {
    not_configured: "Transcription is not set up on this server. Type the text instead.",
    audio_too_long: "That recording is too long. Record a shorter one.",
    audio_unsupported: "This kind of recording can't be transcribed. Type the text instead.",
    transcription_failed: "The recording couldn't be transcribed. Try again in a moment.",
  },
});
