/** A take on a phone, with `expo-audio`. The file is deleted as soon as it is read, or dropped. */
import { Platform } from "react-native";
import { DictationError, type DictationRecorder } from "../../lib/dictation";

type ExpoAudio = typeof import("expo-audio");
type ExpoFileSystem = typeof import("expo-file-system");

/** Speech needs no more, and a minute stays near 250 kB. */
const SOUND = { extension: ".m4a", sampleRate: 16_000, numberOfChannels: 1, bitRate: 32_000, isMeteringEnabled: false };
const OPTIONS = Platform.OS === "ios"
  ? { ...SOUND, outputFormat: "aac ", audioQuality: 64 }
  : { ...SOUND, outputFormat: "mpeg4", audioEncoder: "aac" };

function load(): { audio: ExpoAudio; files: ExpoFileSystem } | null {
  try {
    return {
      audio: require("expo-audio") as ExpoAudio,
      files: require("expo-file-system") as ExpoFileSystem,
    };
  } catch {
    return null;
  }
}

export const recorder: DictationRecorder = {
  async start() {
    const loaded = load();
    if (!loaded) throw new DictationError("unavailable");
    const { audio, files } = loaded;
    if (!(await audio.requestRecordingPermissionsAsync()).granted) throw new DictationError("not_allowed");
    const recording = new audio.AudioModule.AudioRecorder(OPTIONS as never);
    const close = async () => {
      try {
        if (recording.isRecording) await recording.stop();
      } finally {
        await audio.setAudioModeAsync({ allowsRecording: false }).catch(() => {});
      }
    };
    const discard = () => {
      try {
        if (recording.uri) new files.File(recording.uri).delete();
      } catch {
        // Already gone.
      }
      recording.release();
    };
    try {
      await audio.setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recording.prepareToRecordAsync();
      recording.record();
    } catch (error) {
      await close().catch(() => {});
      discard();
      throw error;
    }
    return {
      async stop() {
        try {
          await close();
          if (!recording.uri) throw new DictationError("failed");
          return { audio: await new files.File(recording.uri).base64(), mimeType: "audio/mp4" };
        } finally {
          discard();
        }
      },
      cancel: () => void close().catch(() => {}).finally(discard),
    };
  },
};
