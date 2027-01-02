/**
 * @jest-environment node
 *
 * The speech operations through the app's runtime and a real Postgres, with
 * OpenAI faked at `fetch`. No request leaves the machine.
 */
import { asCaller, readJournal, refusalOf } from "@mrmeg/ops/testing";

import { MAX_AUDIO_BYTES, speechStatus, transcribeSpeech } from "@/core/speech/operations";
import { createAppRuntime, type AppRuntime } from "@/server/ops/runtime";
import { alice, bob, describeDb, key, openTestDb, type TestDb } from "@/test/db";

const AUDIO = Buffer.from("a recording of somebody").toString("base64");
const TAKE = { audio: AUDIO, mimeType: "audio/webm;codecs=opus", language: "en-US" };

describeDb("speech operations", () => {
  const realFetch = global.fetch;
  const realKey = process.env.OPENAI_API_KEY;
  const logged: unknown[] = [];
  const logger = { info: (...a: unknown[]) => logged.push(a), warn: (...a: unknown[]) => logged.push(a), error: (...a: unknown[]) => logged.push(a) };
  let db: TestDb;
  let runtime: AppRuntime;
  let openAi: jest.Mock;

  beforeAll(async () => {
    db = await openTestDb();
  });
  afterAll(async () => {
    await db.close();
  });
  beforeEach(async () => {
    await db.reset();
    logged.length = 0;
    runtime = createAppRuntime(db.adapter, { logger });
    openAi = jest.fn(async () => Response.json({ text: "Water the plants" }));
    global.fetch = openAi as never;
    process.env.OPENAI_API_KEY = "sk-test";
  });
  afterEach(() => {
    global.fetch = realFetch;
    if (realKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = realKey;
  });

  test("status says whether there is a key, to anyone", async () => {
    expect(await asCaller(runtime, null).data(speechStatus, {})).toEqual({ serverFallback: true, textKeptDays: 30 });
    delete process.env.OPENAI_API_KEY;
    expect(await asCaller(runtime, null).data(speechStatus, {})).toEqual({ serverFallback: false, textKeptDays: 30 });
  });

  test("transcribes a take, and neither the journal nor the log holds the recording", async () => {
    const k = key();
    const first = await asCaller(runtime, alice).call(transcribeSpeech, TAKE, k);
    expect(first).toMatchObject({ status: "done", data: { text: "Water the plants" } });

    const row = await readJournal(runtime, first.journalId!);
    expect(row?.input).toEqual({ sha256: expect.stringMatching(/^[0-9a-f]{64}$/) });
    const [dump] = await db.client`select string_agg(j::text, '') as all_rows from ops_journal j`;
    expect(dump!.all_rows).not.toContain(AUDIO);
    expect(JSON.stringify(logged)).not.toContain(AUDIO);

    // A retry with the same key replays the text and is not sent, or charged, again.
    expect(await asCaller(runtime, alice).call(transcribeSpeech, TAKE, k)).toMatchObject({ replayed: true, data: { text: "Water the plants" } });
    expect(openAi).toHaveBeenCalledTimes(1);
    const reused = await refusalOf(asCaller(runtime, alice).call(transcribeSpeech, { ...TAKE, language: "es" }, k));
    expect(reused.code).toBe("conflict");
  });

  test("the text is gone from the journal after the days people are told", async () => {
    let at = Date.now();
    runtime = createAppRuntime(db.adapter, { logger, now: () => new Date(at) });
    const { journalId } = await asCaller(runtime, alice).call(transcribeSpeech, TAKE, key());
    const { textKeptDays } = await asCaller(runtime, null).data(speechStatus, {});
    at += textKeptDays! * 86_400_000 - 60_000;
    await runtime.prune();
    expect(await readJournal(runtime, journalId!)).toBeTruthy();
    at += 120_000;
    await runtime.prune();
    expect(await readJournal(runtime, journalId!)).toBeFalsy();
  });

  test("a failed take can be sent again with its key, and the failure keeps no recording", async () => {
    const k = key();
    openAi.mockResolvedValueOnce(new Response("upstream says no", { status: 500 }));
    expect((await refusalOf(asCaller(runtime, alice).call(transcribeSpeech, TAKE, k))).code).toBe("transcription_failed");
    const [dump] = await db.client`select string_agg(j::text, '') as all_rows from ops_journal j`;
    expect(dump!.all_rows).not.toContain(AUDIO);
    expect(JSON.stringify(logged)).not.toContain("upstream says no");
    expect(await asCaller(runtime, alice).call(transcribeSpeech, TAKE, k)).toMatchObject({ status: "done", replayed: false });
  });

  test("without a key nothing is sent", async () => {
    delete process.env.OPENAI_API_KEY;
    expect((await refusalOf(asCaller(runtime, alice).call(transcribeSpeech, TAKE, key()))).code).toBe("not_configured");
    expect(openAi).not.toHaveBeenCalled();
  });

  test("signed-out callers, oversized takes and unknown formats send nothing", async () => {
    expect((await refusalOf(asCaller(runtime, null).call(transcribeSpeech, TAKE, key()))).code).toBe("unauthenticated");
    const long = Buffer.alloc(MAX_AUDIO_BYTES + 1, 7).toString("base64");
    expect((await refusalOf(asCaller(runtime, alice).call(transcribeSpeech, { ...TAKE, audio: long }, key()))).code).toBe("audio_too_long");
    expect((await refusalOf(asCaller(runtime, alice).call(transcribeSpeech, { ...TAKE, mimeType: "audio/3gpp" }, key()))).code).toBe("audio_unsupported");
    expect(openAi).not.toHaveBeenCalled();
  });

  test("the 61st take in a day is refused, for that person only", async () => {
    for (let n = 0; n < 60; n += 1) await asCaller(runtime, alice).call(transcribeSpeech, TAKE, key());
    expect((await refusalOf(asCaller(runtime, alice).call(transcribeSpeech, TAKE, key()))).code).toBe("rate_limited");
    expect(openAi).toHaveBeenCalledTimes(60);
    expect(await asCaller(runtime, bob).call(transcribeSpeech, TAKE, key())).toMatchObject({ status: "done" });
  });
});
