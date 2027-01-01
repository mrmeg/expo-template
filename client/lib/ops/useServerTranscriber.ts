import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";

import type { TextInput } from "@mrmeg/expo-ui/components/TextInput";
import { opQuery } from "@mrmeg/ops/react-query";

import { speechStatus, transcribeSpeech } from "@/core/speech/operations";

import { opsClient } from "./client";

type Transcriber = NonNullable<React.ComponentProps<typeof TextInput>["transcribe"]>;

/**
 * For a `TextInput`'s `transcribe`: this app's server, which passes a recording
 * to OpenAI. Undefined until the server says it can (`OPENAI_API_KEY`), and when
 * it cannot be asked, so a field never offers what would fail. The recording is
 * made only after the person agreed to OpenAI, by name. For a signed-in screen:
 * the operation refuses anyone else.
 */
export function useServerTranscriber(): Transcriber | undefined {
  const { data } = useQuery({ ...opQuery(opsClient, speechStatus, {}), staleTime: Infinity, retry: false });
  const available = data?.serverFallback === true;
  const textKeptDays = data?.textKeptDays;
  return useMemo(
    () => available
      ? {
          service: "OpenAI",
          textKeptDays,
          transcribe: async (take) => (await opsClient.call(transcribeSpeech, take)).text,
        }
      : undefined,
    [available, textKeptDays],
  );
}
