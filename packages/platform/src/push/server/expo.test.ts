/** @jest-environment node */
import { expoTransport } from "./expo";

test("a request that never ends is given up after 10 seconds, before the outbox lease", async () => {
  jest.useFakeTimers();
  try {
    const sending = expect(expoTransport(() => new Promise<Response>(() => {})).send([{}])).rejects.toThrow("Expo send request failed");
    await jest.advanceTimersByTimeAsync(10_000);
    await sending;
  } finally {
    jest.useRealTimers();
  }
});
