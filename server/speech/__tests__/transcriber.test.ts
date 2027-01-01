/** @jest-environment node */
import { audioFormat, getTranscriber, iso639, openAiTranscriber, TranscriptionError } from "../transcriber";

const take = { bytes: new Uint8Array([1, 2, 3]), mimeType: "audio/webm", extension: "webm" };

describe("openAiTranscriber", () => {
  it("posts the take to OpenAI's documented endpoint, model and language field", async () => {
    const fetchImpl = jest.fn(async () => Response.json({ text: " Water the plants. ", languages: [{ code: "en" }] }));
    await expect(openAiTranscriber("sk-test", fetchImpl as never)({ ...take, language: "en" })).resolves.toBe("Water the plants.");

    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.openai.com/v1/audio/transcriptions");
    expect(init.headers).toEqual({ authorization: "Bearer sk-test" });
    const body = init.body as FormData;
    expect([...body.keys()].sort()).toEqual(["file", "languages[]", "model"]);
    expect(body.get("model")).toBe("gpt-transcribe");
    expect(body.get("languages[]")).toBe("en");
    const file = body.get("file") as File;
    expect(file.name).toBe("dictation.webm");
    expect(file.type).toBe("audio/webm");
    expect(new Uint8Array(await file.arrayBuffer())).toEqual(take.bytes);
  });

  it.each([
    [400, "unsupported"],
    [401, "failed"],
    [429, "failed"],
    [500, "failed"],
  ])("HTTP %i is %s, without the answer's text in the error", async (status, reason) => {
    const fetchImpl = async () => new Response("secret words", { status });
    const error = await openAiTranscriber("sk-test", fetchImpl as never)(take).catch((e) => e);
    expect(error).toBeInstanceOf(TranscriptionError);
    expect(error).toMatchObject({ reason, status });
    expect(String(error)).not.toContain("secret words");
  });

  it("fails on a network error and on an answer without text", async () => {
    await expect(openAiTranscriber("k", (async () => { throw new TypeError("offline"); }) as never)(take)).rejects.toMatchObject({ reason: "failed", status: null });
    await expect(openAiTranscriber("k", (async () => Response.json({})) as never)(take)).rejects.toMatchObject({ reason: "failed" });
  });
});

test("the recorder's MIME type loses its codecs, and an unknown one is refused", () => {
  expect(audioFormat("audio/webm;codecs=opus")).toEqual({ mimeType: "audio/webm", extension: "webm" });
  expect(audioFormat("Audio/MP4; codecs=mp4a.40.2")).toEqual({ mimeType: "audio/mp4", extension: "m4a" });
  expect(audioFormat("audio/3gpp")).toBeNull();
  expect(audioFormat("constructor")).toBeNull();
});

test("languages become ISO 639-1, or are left out", () => {
  expect(iso639("en-US")).toBe("en");
  expect(iso639("pt_BR")).toBe("pt");
  expect(iso639("fil-PH")).toBeUndefined();
  expect(iso639(undefined)).toBeUndefined();
});

test("no key, no transcriber", () => {
  expect(getTranscriber({})).toBeNull();
  expect(getTranscriber({ OPENAI_API_KEY: "  " })).toBeNull();
  expect(getTranscriber({ OPENAI_API_KEY: "sk-test" })).toBeInstanceOf(Function);
});
