/** A take in the browser, with `MediaRecorder`. Kept in memory only. */
import { DictationError, type DictationRecorder } from "../../lib/dictation";

const TYPES = ["audio/webm;codecs=opus", "audio/mp4", "audio/webm", "audio/ogg;codecs=opus"];

const base64 = (blob: Blob) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result).split(",", 2)[1] ?? "");
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});

export const recorder: DictationRecorder = {
  async start(signal) {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1 } }).catch((cause: unknown) => {
      throw new DictationError((cause as { name?: string } | null)?.name === "NotAllowedError" ? "not_allowed" : "failed", { cause });
    });
    const close = () => stream.getTracks().forEach((track) => track.stop());
    if (signal.aborted) {
      close();
      return null;
    }
    try {
      const mimeType = TYPES.find((type) => MediaRecorder.isTypeSupported(type));
      const media = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 32_000 });
      const parts: Blob[] = [];
      media.ondataavailable = ({ data }) => void parts.push(data);
      // It can also stop by itself, on an error; the microphone is then let go too.
      const stopped = new Promise<void>((resolve) => {
        media.onstop = () => {
          close();
          resolve();
        };
      });
      media.start();
      return {
        async stop() {
          try {
            if (media.state !== "inactive") media.stop();
            await stopped;
            return { audio: await base64(new Blob(parts)), mimeType: media.mimeType || mimeType || "audio/webm" };
          } finally {
            close();
          }
        },
        cancel: () => {
          if (media.state !== "inactive") media.stop();
          close();
        },
      };
    } catch (error) {
      close();
      throw error;
    }
  },
};
